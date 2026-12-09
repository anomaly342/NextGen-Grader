# 0009. Teacher uploads live in RustFS; judge files stay in `fsobjects`

- Status: accepted
- Date: 2026-12-05

## Context

A Problem's statement may be Markdown, PDFs, or both, and a Problem may have several PDFs. Spec #53 first put each PDF
in `fsobjects`, the Postgres large-object table the CMS Workers share with us (ADR 0007). The Workers never read a PDF.
Teacher uploads (statement PDFs now, maybe images or attachments later) are larger than source files, are read by many
Students, and gain nothing from sitting in a table whose shape CMS owns.

## Decision

Every file a Teacher uploads for Students to read goes to **RustFS**, a self-hosted S3-compatible object store, in one
bucket. A file's key is its content's SHA-1 under a prefix per kind: a statement PDF is `statements/<sha1>.pdf`. The
database stores only the SHA-1s: `Problem.statementPdfSha1s` is an ordered `text[]`. Endpoint, bucket and credentials
are configuration (`S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`), never stored in rows. The
bucket is private: the API checks access, then streams the file or hands out a short-lived signed URL.

Files the judge touches (Student sources, test-case input and output, Students' outputs) stay in `fsobjects`: the
Workers read nothing else.

## Considered Options

- **`fsobjects` for PDFs too.** One storage system and one backup, but Teacher files share a table CMS owns, and the API
  loads each file whole through `lo_get`.
- **AWS S3.** No server to run, but the first external cloud dependency in a system that runs on campus machines.
- **MinIO.** S3-compatible and self-hosted, but its free edition has changed direction recently.
- **RustFS.** Chosen: S3-compatible, self-hosted, Apache 2.0, with a 1.x release line. Pinned to one image tag.
- **Full URL in the row.** Rejected: dev, e2e and production have different hosts, so copying a database or moving
  RustFS would point every row at the wrong place.
- **A child table per file (with a name).** Rejected for now: an ordered array of SHA-1s is enough; the page labels
  several PDFs by position.

## Consequences

- Two stores to back up: Postgres (including `fsobjects`) and the RustFS bucket.
- A row and its object can disagree: an upload whose row never commits leaves an unreferenced object. Content keys make
  that harmless and make re-uploads idempotent; a cleanup job can remove objects no row names.
- PDFs have no stored file names; downloads are named after the Problem.
- Local development runs RustFS from `docker-compose.yml`; e2e suites that read Teacher files need it too.
- RustFS is young: bump its pinned image only on purpose, after reading the release notes.
