<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ npm install
```

## Environment

`bun run dev` reads `.env.development` (gitignored). Browsers reach the API only through the web host's `/api` rewrite
to Nest's `/api/v1` prefix (ADR 0002), so auth cookies stay on the web host.

| Variable                                   | Example (local)                                  | Notes                                                                                                                              |
| ------------------------------------------ | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| `PORT`                                     | `4000`                                           | Nest listens here; the web app's `API_INTERNAL_URL` points at it.                                                                  |
| `WEB_URL`                                  | `http://localhost:3000`                          | Allowed CORS origin, for local dev tools only.                                                                                     |
| `GOOGLE_CALLBACK_URL`                      | `http://localhost:3000/api/auth/google/callback` | Always `<web host>/api/auth/google/callback`, never the API host. Register each one as a redirect URI in the Google OAuth console. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |                                                  | Google OAuth client.                                                                                                               |
| `JWT_SECRET`                               |                                                  | Signs session cookies.                                                                                                             |
| `NODE_ENV`                                 | `production`                                     | `production` makes auth cookies `Secure` (HTTPS only).                                                                             |
| `DATABASE_URL`, `REDIS_URL`                |                                                  | Postgres and Redis.                                                                                                                |
| `S3_ENDPOINT`, `S3_BUCKET`                 | `http://localhost:9000`, `nextgen-grader`        | RustFS and the bucket of Teacher uploads (ADR 0009).                                                                               |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` |                                                  | RustFS credentials; the local ones are in `docker-compose.yml`.                                                                    |
| `JUDGE_VMS`                                | `192.168.56.10:26000:3`                          | CMS Workers, `host:firstPort:count` per judge VM, comma-separated (`docs/ops/judge-vm.md`). Unset: Submissions wait in the queue.  |
| `JUDGE_BATCH_SIZE`                         | `1`                                              | Test cases per evaluation job group. Default 1.                                                                                    |

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests: starts Postgres, Redis and RustFS with docker compose, migrates a separate
# `nextgen_grader_e2e` database and uses Redis db 15 and its own RustFS bucket, so dev
# data is never touched.
# Each test starts from empty tables and an empty Redis db. Google is faked
# (test/support/fake-google-oauth.service.ts) and the clock is movable
# (test/support/fake-clock.service.ts). Override targets with
# E2E_DATABASE_URL / E2E_REDIS_URL. Runs from apps/api or the repo root.
# test/judge.e2e-spec.ts is skipped unless JUDGE_VMS is set (docs/ops/judge-vm.md, section 6).
$ bun run test:e2e

# test coverage
$ npm run test:cov
```

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it
runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more
information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out
[Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment
straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than
managing infrastructure.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Visualize your application graph and interact with the NestJS application in real-time using
  [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official
  [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and
  [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If
you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).
