# Deployment

How the API is reached in production, and what that means for code that keys on the client IP or keeps state in process
memory.

> **Stub.** The open questions below are not answered yet. Until they are, treat anything keyed by client IP or held in
> memory as unverified in production.

## What the code assumes today

- **Client IP is `req.ip`, with Express's default `trust proxy` (off).** Nothing in `apps/api` calls
  `app.set('trust proxy', …)`. Behind a reverse proxy, `req.ip` is the proxy's address, so every user shares one IP.
- **No in-process rate limiter is wired** (the earlier `@nestjs/throttler` setup in
  [ADR-0001](../adr/0001-login-rate-limit-via-nestjs-throttler.md) was removed). If rate limiting is added later, decide
  whether counters belong in Redis or at the reverse proxy.
- **Sessions are in Redis** (`REDIS_URL`), so they are shared across instances.
- `docker-compose.yml` runs Postgres, Redis and RustFS, for local development. It has no proxy and no API container.
- **Teacher uploads are in RustFS** ([ADR-0009](../adr/0009-teacher-uploads-in-rustfs.md)), a private bucket reached
  through `S3_ENDPOINT`. Back it up alongside Postgres, and set real `RUSTFS_ACCESS_KEY` / `RUSTFS_SECRET_KEY`: the
  image's documented default (`rustfsadmin`) is public.
- **Judging runs on CMS Workers in a separate VM** ([judge-vm.md](judge-vm.md),
  [ADR-0007](../adr/0007-api-drives-cms-workers-over-rpc.md)). Every API host must reach each Worker port listed in
  `JUDGE_VMS`, and nothing else may: the Worker RPC has no authentication. The Workers in turn must reach the API's
  Postgres, because they read and write `fsobjects`.
- **Which Worker is busy or unhealthy is held in each API instance's memory.** Several instances need no shared lock: a
  Worker that is busy for another instance refuses the job, and the instance tries the next Worker. Each instance takes
  as many queued Submissions (BullMQ, in Redis) at once as `JUDGE_VMS` lists Workers.
- **Every API instance queues all Submissions in progress again, once a minute.** This recovers those whose job was lost
  in an outage, a crash or an API restart. BullMQ ignores a job that is still there, so several instances need no shared
  lock.
- **An API that shuts down does not wait for the Workers.** It stops judging at once, and its Submissions in progress
  are judged again from the start, about 10 seconds later or when the once-a-minute check queues them.
- **Live Submission results go over Socket.IO, with its Redis adapter.** Every API instance connects to `REDIS_URL` for
  it, so an event from the instance that judges a Submission reaches a page connected to another one. Two deployments
  may share one Redis server only on different database numbers.
- **Every proxy in front must let WebSocket upgrades through** on `/api/socket.io` (the web host, which rewrites it to
  the API's `/api/v1/socket.io`). Socket.IO's long-polling is off, so no sticky sessions are needed. Without the
  WebSocket the page still works, but updates only every 30 seconds.

## Open questions

1. Does anything sit in front of the API (nginx, a campus load balancer, the Next.js server proxying `/api`)? If yes:
   how many hops, and does it set `X-Forwarded-For`?
   - If yes, the API needs `trust proxy` set to that hop count (or the proxy's address) before anything relies on
     `req.ip` being the student's IP.
2. How many API instances run at once?
   - More than one: any future rate limiter or cache that needs cross-instance consistency must live in Redis or the
     proxy, not process memory.
3. Where does the API run (VM, container host), and who owns it?
