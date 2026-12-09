# Prisma 8: storing and reading `fsobjects` bytes without raw SQL

Research note, 2026-12-09. Installed version: `@prisma/orm-postgres@8.0.0-rc.23` (`packages/prisma/package.json` L18;
the local skill says the same, `packages/prisma/.claude/skills/prisma-8/SKILL.md` L18). Postgres is 17
(`docker-compose.yml` L3), so the PostgreSQL docs are cited at `/docs/17/`. CMS is cited at tag
[`v1.5.1`](https://github.com/cms-dev/cms/tree/v1.5.1).

Package source is cited from the Bun store. The three prefixes used below:

- `FAMILY` =
  `node_modules/.bun/@prisma+orm-family-sql@8.0.0-rc.23+2c3105eee1cec98d/node_modules/@prisma/orm-family-sql/dist`
- `TARGET` =
  `node_modules/.bun/@prisma+orm-target-postgres@8.0.0-rc.23+15017603a387377d/node_modules/@prisma/orm-target-postgres/dist`
- `FRAMEWORK` =
  `node_modules/.bun/@prisma+orm-framework@8.0.0-rc.23+1fb4c65d43e298b9/node_modules/@prisma/orm-framework/dist`

"Verified" means read in that source or doc. "Inferred" means it follows from what was read but was not run.

## Summary / recommendation

**Not with the ORM or query builder alone.** No non-raw Prisma 8 lane can put `lo_from_bytea(...)` in an INSERT value,
and no codec can turn an `oid` into bytes. **Yes, if Postgres does the large-object work**: add a view over `fsobjects`
that exposes `lo_get(loid) AS bytes`, plus an `INSTEAD OF INSERT` trigger that calls `lo_from_bytea`. Both are created
by a hand-written `rawSql` step in a migration and leave `fsobjects` untouched. The app then uses plain `create` and
`where(...).first()` on a model mapped to the view with `@@control(observed)`.

Recommendation: keep today's raw SQL unless "ORM only" is worth a spike. If it is, the view is the only option that
costs a reasonable amount. See [Recommendation](#recommendation).

| Option                                                                   | Avoids raw SQL in app code?           | Keeps CMS schema?               | Cost                                                                                                                        |
| ------------------------------------------------------------------------ | ------------------------------------- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| A. Today: `db.raw.sql` in `FsObjectsService`                             | No                                    | Yes                             | None. A documented lane; two statements                                                                                     |
| B. `fns.raw` fragments inside `db.sql` builder queries                   | No (raw fragments), and INSERT is out | Yes                             | Low for reads. Writes impossible (values are always parameters). Also needs `db.sql`, which `PrismaService` does not expose |
| C. Custom codec for the `oid` column                                     | n/a                                   | Yes                             | **Not possible.** A codec is JS-only, with no database access and no SQL lowering                                           |
| D. Own extension pack contributing `loGet` / `loFromBytea` operations    | Yes (SQL lives in the pack)           | Yes                             | High. Write and maintain a pack against rc APIs. INSERT still cannot take the operation, so it is insert + update in a txn  |
| E. View `fsobject_files` + `INSTEAD OF INSERT` trigger, `observed` model | **Yes**                               | **Yes** (new objects beside it) | Medium. Hand-written `rawSql` migration step, a second model, verify warnings to check in a spike                           |
| F. Read `pg_largeobject` pages directly                                  | Read only                             | Yes                             | Not viable. The catalog is not readable by ordinary roles, and writing still needs `lo_from_bytea`                          |

## 1. Can the ORM or the query builder call `lo_from_bytea` / `lo_get`?

**ORM (`db.orm`, what `PrismaService` exposes): no, in either position.** Verified.

- **Writes.** Every value given to `create` / `createAll` / `createAndCount` / `upsert` becomes a bound parameter:
  `toParamAssignments` and `normalizeInsertRows` call `ParamRef.of(value, { codec })` for each column
  (`FAMILY/orm-client.mjs` L1607-1652). An expression cannot be passed. The input types are `ResolvedScalarCreateInput`
  (`FAMILY/orm-client.d.mts` L1710, L1744).
- **Reads.** The ORM's `select` takes field names (`queries-postgres.md` L306-336). The skill sends computed projections
  to the SQL builder (`queries-postgres.md` L542, L590-608).
- **Repo wiring.** `PrismaService` exposes only `db.orm.public.<Model>` getters (`apps/api/src/prisma/prisma.service.ts`
  L13-41), as the rule asks (`.claude/rules/backend-nestjs.md`, "Persist through `PrismaService`").

**SQL builder (`db.sql.<ns>.<table>`): reads yes, but only through a raw fragment. Inserts no.** Verified.

- `fns` is made of the built-ins plus every registered query operation (`FAMILY/functions-DO1k8KLB.mjs` L62-85). The
  only built-in that can name an arbitrary SQL function is `raw: createRawSql(...)` (L76). Its
  ``fns.raw`…`.returns(codec)`` builds a `RawExpr` (`FAMILY/expression-impl-DtbmFnnz-Dal0IYDE.mjs` L91-120).
  `queries.md` L229 documents it: "For an expression fragment inside a builder query, use `fns.raw` in a `.select(...)`
  callback". So this works, and it is still raw SQL:
  ``db.sql.public.fsobjects.select('bytes', (f, fns) => fns.raw`lo_get(${f.loid})`.returns('pg/bytea@1'))``. The
  select-callback path is `resolveSelectArgs` (`FAMILY/builder__runtime.mjs` L525-571).
- `insert(rows)` also turns every value into a parameter: `buildParamValues` calls `ParamRef.of(value, …)`
  (`builder__runtime.mjs` L834-849). `InsertQueryImpl` has only `returning`, `annotate` and `build`, with no
  `onConflict` (L879-926). So `lo_from_bytea` cannot be an INSERT value.
- `update((f, fns) => ({ col: expr }))` does take expressions (`evaluateUpdateCallback`, L860-865; used at L1109-1112).
  A write would therefore be "insert a placeholder `loid`, then update it with an expression" in one transaction, and
  the expression would again be `fns.raw` or an extension operation.

**Named SQL functions without `fns.raw` need query operations.** Verified for the target, inferred for extensions.

- The Postgres target contributes operations such as `ilike` and `fullTextRank`, each with a SQL template, e.g.
  `lowering: { targetFamily: 'sql', template: 'ts_rank(…)' }` (`TARGET/target__runtime.mjs` L93-191). It registers them
  as `queryOperations: () => postgresQueryOperations()` (L199).
- The renderer substitutes `{{self}}` / `{{argN}}` into the template (`TARGET/sql-renderer-DrSed-6w-Bt8Hx2pU.mjs`
  L449-460).
- The skill says extensions inject helpers into the same `fns` (`queries-postgres.md` L558; pgvector and postgis are its
  examples).
- So a pack of our own could add `fns.loGet(f.loid)`. That is option D. I did not find a pack-authoring guide in the
  local skill beyond `references/upgrade-extension.md` (upgrades only), so the cost is a guess, and high.

## 2. Could a codec or extension map the `oid` column to bytes transparently?

**No.** Verified.

- `loid Raw(sql\`oid\`)`emits codec`sql/raw@1` (`packages/prisma/src/prisma/contract.json` L760-768). That codec passes values through unchanged (`FAMILY/ast-C3itulLi.mjs`L343-373:`toWire`/`fromWire`
  return their input).
- A codec is two async JS functions, `toWire(value, ctx)` and `fromWire(wire, ctx)`
  (`FAMILY/types-ijhejJhK-BqfwP5Cc.d.mts` L45-48). Their `ctx` holds only `column?` (L21-23) and `signal?`
  (`orm-framework/dist/codec-types-B4wPvO-K-BIPFT7EP.d.mts` L326-328), so a codec has no connection to run `lo_get` /
  `lo_from_bytea` with.
- A codec also cannot change the SQL text around its column. SQL lowering exists for aggregates
  (`ExpressionImpl. projectionAst`, `expression-impl…mjs` L150-167; `aggregate(...)` in `builder__runtime.mjs` L189-230)
  and for query operations (section 1). It does not exist for codecs. I searched the codec descriptor registry for a
  lowering hook and found none (`FAMILY/codec-descriptor-registry-UiFDvDj4.mjs`).
- The contract docs list no computed or virtual fields, callbacks or hooks. Lifecycle callbacks are "Not supported"
  (`contract.md` L521-528).

## 3. Postgres side: a view plus an `INSTEAD OF` trigger (option E)

**PostgreSQL facts.** All verified in the PG 17 docs.

- `lo_from_bytea(loid oid, data bytea) → oid` "Creates a large object and stores data in it. If loid is zero then the
  system will choose a free OID". `lo_get(loid oid [, offset, length]) → bytea` "Extracts the large object's contents"
  ([Table 33.1, lo-funcs](https://www.postgresql.org/docs/17/lo-funcs.html)).
- A view whose select list has a scalar function call can still be automatically updatable, but that column is
  read-only: "an error will be raised if an `INSERT` … attempts to assign a value to it"
  ([CREATE VIEW, Updatable Views](https://www.postgresql.org/docs/17/sql-createview.html)). So `bytes` cannot be written
  through an automatically updatable view, and a trigger is needed.
- "You can get the effect of an updatable view by creating `INSTEAD OF` triggers on the view"
  ([CREATE VIEW](https://www.postgresql.org/docs/17/sql-createview.html)). They "must be marked `FOR EACH ROW`, and can
  only be defined on views" ([CREATE TRIGGER](https://www.postgresql.org/docs/17/sql-createtrigger.html)).
- Returning `NEW` "will cause the count of the number of rows affected by the command to be incremented", and the
  returned row feeds `INSERT RETURNING`. Returning `NULL` means no change
  ([Overview of Trigger Behavior](https://www.postgresql.org/docs/17/trigger-definition.html)).
- **`INSERT … ON CONFLICT` against a trigger-updatable view is not documented** on the CREATE VIEW, CREATE TRIGGER or
  INSERT pages. Don't rely on it: put the conflict handling inside the trigger.
- `pg_largeobject` "was publicly readable" before 9.0; "This is no longer the case"
  ([pg_largeobject](https://www.postgresql.org/docs/17/catalog-pg-largeobject.html)). That rules out option F.
- Large objects have owners. "`SELECT` privileges are required to read a large object, and `UPDATE` privileges are
  required to write" ([lo-implementation](https://www.postgresql.org/docs/17/lo-implementation.html)). This applies to
  every option equally: the Workers today use the same `postgres` user as the API (`docs/ops/judge-vm.md` L80-81,
  L113-114).

**Sketch (not committed code).** This is the SQL for a hand-written migration step.

```sql
CREATE VIEW fsobject_files AS
  SELECT digest, lo_get(loid) AS bytes, description FROM fsobjects;

CREATE FUNCTION fsobject_files_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO fsobjects (digest, loid, description)
    VALUES (NEW.digest, lo_from_bytea(0, NEW.bytes), NEW.description);
  RETURN NEW;
EXCEPTION WHEN unique_violation THEN
  RETURN NULL; -- the bytes are already stored: keep the one existing row
END $$;

CREATE TRIGGER fsobject_files_insert INSTEAD OF INSERT ON fsobject_files
  FOR EACH ROW EXECUTE FUNCTION fsobject_files_insert();
```

- The `EXCEPTION` block rolls back to a savepoint, so the large object made by `lo_from_bytea` is undone too, and the
  orphan that today's `ON CONFLICT DO NOTHING` can leave behind (`fs-objects.service.ts` L22-24) goes away.
  **Inferred**: large-object creation is transactional because it writes catalog rows. Confirm this in the spike.
- Reads by `digest` should evaluate `lo_get` for the matching row only, because the planner inlines a simple view.
  **Inferred**; check with `EXPLAIN`.

**Modelling the view in the contract.** Verified in source, except where noted.

- `@@control(observed)` keeps the planner from emitting DDL for the model. `callAllowedUnderControlPolicy` returns
  `false` for `external` and `observed` (`FAMILY/control-DcEzEBvW.mjs` L1263-1271). The docs say: "`observed` (Prisma
  reads but never writes)" ("writes" means DDL), and `@@control` syntax is at `migrations.md` L614 and `contract.md`
  L460-473.
- The ORM and builder runtimes never read the control policy. `observed` does not occur in `FAMILY/orm-client.mjs` or
  `builder__runtime.mjs`, so writes to such a model are not blocked.
- Introspection lists only `table_type = 'BASE TABLE'` (`TARGET/contract-contributions-DpTbtESH-CxVtT7cT.mjs` L609-613).
  So `db verify` and the migrate postcheck will see the view model as a missing table.
- `observed` "warns on everything", while `external` still fails on "existence and declared-shape divergences"
  (`FRAMEWORK/control-DzRwUDn-.mjs` L1011-1027). So it must be `observed`, not `external`. **Not verified**: whether
  `db migrate` or `db verify` exit non-zero on such warnings. That is the first thing a spike must check.
- The view, function and trigger are created by a
  `rawSql({ id, label, operationClass, target, precheck, execute, postcheck })` operation added by hand to the planned
  `migration.ts` (`migrations.md` L409). `db update` never creates them (the model is `observed`), so a database built
  with `db update` lacks the view. The e2e database uses `db migrate` (`.claude/rules/prisma-db.md` step 4).

```prisma
// Read/write view over fsobjects (migration-created); not a table.
model FsObjectFile {
  digest      String(storage: varchar)  @id
  bytes       Bytes
  description String(storage: varchar)?

  @@map("fsobject_files")
  @@control(observed)
}
```

- The service would then be `createAndCount([{ digest, bytes, description }])` and
  `where({ digest }).select('bytes').first()`. Use `createAndCount`, not `create`, because the count plan has no
  `RETURNING` (`compileInsertCount`, `FAMILY/orm-client.mjs` L1666-1670). That avoids echoing the bytes back, and avoids
  an empty `RETURNING` when the trigger returns `NULL`.
- The model breaks the repo's "every model has `updatedAt` / `createdAt`" rule (`.claude/rules/prisma-db.md`), as
  `FsObject` already does. The exception needs writing down.

## 4. How CMS v1.5.1 reads and writes the large objects

All verified in the CMS source.

- **Table.** `fsobjects` has `digest String primary_key`, `loid OID nullable=False default=0` and
  `description Unicode nullable=True`
  ([fsobject.py L345-371](https://github.com/cms-dev/cms/blob/v1.5.1/cms/db/fsobject.py#L345-L371)).
- **Write.** `DBBackend.create_file` first looks the digest up and returns `None` if it already exists. Otherwise it
  opens `LargeObject(0, 'wb')`
  ([filecacher.py L323-342](https://github.com/cms-dev/cms/blob/v1.5.1/cms/db/filecacher.py#L323-L342)). That object is
  created with `lo_creat` and opened with `lo_open`
  ([fsobject.py L99-114](https://github.com/cms-dev/cms/blob/v1.5.1/cms/db/fsobject.py#L99-L114)), then filled with
  `lowrite` ([L220-245](https://github.com/cms-dev/cms/blob/v1.5.1/cms/db/fsobject.py#L220-L245)).
- **Commit.** `commit_file` inserts the row. On `IntegrityError` it calls `LargeObject.unlink(fobj.loid)` (`lo_unlink`)
  and keeps the existing row
  ([filecacher.py L344-373](https://github.com/cms-dev/cms/blob/v1.5.1/cms/db/filecacher.py#L344-L373);
  [fsobject.py L330-342](https://github.com/cms-dev/cms/blob/v1.5.1/cms/db/fsobject.py#L330-L342)). The trigger above
  has the same outcome: one row per digest and no orphan object.
- **Read.** `get_file` → `get_lobject('rb')` → `lo_open` + `loread`
  ([filecacher.py L311-321](https://github.com/cms-dev/cms/blob/v1.5.1/cms/db/filecacher.py#L311-L321);
  [fsobject.py L192-218](https://github.com/cms-dev/cms/blob/v1.5.1/cms/db/fsobject.py#L192-L218)).
- **Compatibility.** CMS only ever touches `fsobjects` and the large objects by `loid`. A view, function and trigger
  beside the table are invisible to it. Objects made by `lo_from_bytea` are ordinary large objects that `lo_open` /
  `loread` can read (**inferred** from the function docs; today's raw SQL already depends on this). ADR 0007 L31 ("must
  keep CMS's exact columns and large-object storage") is kept, because `fsobjects` itself does not change.

## 5. Can `upsert` or insert-if-not-exists keep the one existing row?

**Yes, for scalar columns. It does not help with `loid`.** Verified.

- `createAll` / `createAndCount(rows, { onConflict: 'skip', conflictOn? })` compile to `ON CONFLICT … DO NOTHING`
  (`FAMILY/orm-client.d.mts` L1189-1203; `orm-client.mjs` L1655-1664). This needs the `insertOnConflictSkip` capability.
- `upsert({ create, update: {} })` compiles to `ON CONFLICT (pk) DO UPDATE` that sets the first conflict column to
  itself. The doc warns this "is an update: update triggers fire, the row is locked" (`orm-client.d.mts` L1712-1748;
  `upsertAst`, `orm-client.mjs` L1709-1714). `createAndCount` with skip is the cleaner fit.
- On `fsobjects` itself, both still need a `loid` value from JS, i.e. a large object that already exists, so they cannot
  replace `lo_from_bytea`. They also cannot express today's "`WHERE NOT EXISTS`, so no large object is made for known
  bytes".
- Through the view (option E), conflict handling moves into the trigger, because `ON CONFLICT` on a trigger-updatable
  view is undocumented (section 3). The app needs no `onConflict` option.

## Recommendation

1. **Default: keep option A.** `db.raw.sql` is Prisma 8's documented lane for this (`queries.md` L229,
   `queries-postgres.md` L684). Large objects have no ORM form, the service is two statements, and it is the only module
   that needs it. Record it as a named exception to "persist through `PrismaService`" in
   `.claude/rules/backend-nestjs.md`, so the next reviewer doesn't flag it.
   - Optional fix: today's race leaves an orphan large object, while CMS unlinks its own. A plpgsql function with the
     same `EXCEPTION WHEN unique_violation` body as the trigger above, called through the raw lane, would close that.
2. **If the ORM-only rule must hold: option E, after a short spike** that checks:
   - (a) `db migrate` and `db verify` pass with an `observed` model that has no base table.
   - (b) `createAndCount` on the view returns 1 and 0 as expected.
   - (c) a rolled-back `lo_from_bytea` leaves no orphan.
   - (d) `EXPLAIN` shows `lo_get` evaluated for one row.
3. **Don't pursue B, C, D or F.** B is still raw SQL and cannot insert. C is impossible. D costs a whole extension pack
   and still cannot insert. F cannot read the catalog.
