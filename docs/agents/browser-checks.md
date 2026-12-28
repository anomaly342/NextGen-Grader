# Browser checks

How an agent reads a design and checks `apps/web` by eye. Both go through Browser MCP, which drives the user's own
Chrome, signed in as the user. Open a new tab for each job, look only at the pages the job needs, and close the tab when
done.

## Reading a Claude Design page

A ticket's design is a `claude.ai/artifact/…` link to a Claude Design canvas. The docs connector refuses it and a web
fetch gets an empty shell; only Browser MCP renders it. When Browser MCP answers "paused", ask the user to click Resume.

- Each artboard is a state ("all states, desktop", "390px", "component"). List them with `find "Artboard"`.
- Read structure with `snapshot <ref> --depth N` and text with `get text <ref>`.
- Read exact CSS with `get attr style <ref>`: the design's elements carry inline styles, so this gives sizes, colors,
  padding and font weights.
- `eval` with a ref gets `undefined` inside the artboard iframes, and canvas screenshots are too small to read. Use the
  two commands above instead.
- Refs die when the tab closes or reloads; take a fresh `snapshot` after reopening.
- `screenshot` of the canvas times out. To read around an element, `find` it, then read its neighbours by adjacent ref
  numbers (`f16e497` → `f16e496`, `f16e498`): a parent and siblings sit one or two numbers away.

Where the design and the ticket disagree on behaviour, the ticket wins; ask the user before deciding a gap the design
leaves (a control it does not draw).

## Checking a page by eye

The user usually runs `next dev` for `apps/web` on `http://localhost:3000` against their own API, and Next allows one
dev server per app. Check there: it hot-reloads every saved change, so there is nothing to build or start.

When neither server is running, start both in the background, `bun run dev` in `apps/api` and in `apps/web`. The API is
ready when its log says "successfully started" (a grep for `error` matches "Found 0 errors"); the web app is ready when
`/login` answers. Stop both when done.

1. Open `http://localhost:3000/<page>` in a new tab. The user's own session signs it in; otherwise sign in on `/login`
   as the seeded dev Student `test01` / `password123` (no Google account needed).
2. For a list that needs data, run a seeder from `packages/prisma/src/seeds/` in `packages/prisma`:
   `bun src/seeds/problems.ts` (Problems, Section assignments and judged Submissions) or
   `bun src/seeds/my-classrooms.ts` (enough Classrooms for every My Classrooms state). Each creates `test01` when
   missing, enrols it, and writes to the `DATABASE_URL` in `packages/prisma/.env`.
3. Walk each state the ticket names: controls, URL after each change, Back, keyboard focus. Use `getByRole('main')` when
   `snapshot main` matches more than one element. Read values with `eval` and look with `screenshot` (if Browser MCP
   `screenshot` times out, use the headless harness below).
4. Close the tab.

For interactive Browser MCP checks of states the real API will not produce (a 500, a never-ending request), run
`apps/web/scripts/visual/fake-api.mjs` (gitignored; its header lists the cookie values) behind a production build, since
a second `next dev` refuses to start. From `apps/web`: run the fake API with `PORT=4100`, then
`API_INTERNAL_URL=http://localhost:4100 next build` (the `/api` rewrite is fixed at build time) and
`next start -p 3123`. Open `http://127.0.0.1:3123`, not `localhost`: the user's HttpOnly `ngg.sid` for `localhost` (any
port) overrides a cookie set from JS. Set the test cookie with `document.cookie`, and delete it and stop both servers
afterwards. Never touch the user's own `localhost` cookies.

## Checking live judging

`bun run --cwd apps/api live-check`, in the background, starts the web app and the API with a fake Worker that takes 3 s
per reply, so each status stays on screen. It has its own ports, builds and seeded database, so the user's dev servers
keep running. About 45 seconds later it prints "Ready:" with the URL and the sign-in.

The fake Worker accepts every source. To submit without the upload form, `eval` on a signed-in page: `POST` a `FormData`
with a `file` to `/api/problems/<id>/submissions`, then go to `/submissions/<id>` with the id it returns.

Stopping the background task kills it before it can delete its data. Afterwards run
`bun run --cwd apps/api live-check --clean`, which deletes it.

## Headless screenshots (390px and desktop)

Chrome windows do not go below about 500px wide. For exact 390px and desktop screenshots — or when Browser MCP
`screenshot` times out — use the local headless Chrome harness in `apps/web/scripts/visual/` (gitignored):

- Run from `apps/web` with Node (not Bun): `node scripts/visual/run.mjs scripts/visual/scenarios/<name>.json` (add
  `--no-build` to reuse an existing fake-API build).
- `run.mjs` starts `fake-api.mjs` on `4100`, builds and starts `apps/web` on `3123`, runs `shoot.mjs` in headless Chrome
  at each scenario's exact width (including `390`), saves PNGs to `apps/web/scripts/visual/shots/`, and stops both
  servers.
- Read the header comments in `run.mjs` and `shoot.mjs` for scenario JSON fields (`url`, `width`, `height`, `cookie`,
  `steps`) and `--baseline <dir>` comparisons.
