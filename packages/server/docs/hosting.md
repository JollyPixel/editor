# Hosting

The hosted studio is one long-running Node.js process, version 24 or later, with a
persistent disk, behind a TLS reverse proxy. Serverless platforms do not fit: rooms
live in memory and clients keep WebSockets open.

[VPS](./vps.md) is the step-by-step version, with systemd and Caddy.

## Build and start

From the repository root:

```bash
$ pnpm install
$ pnpm --filter @jolly-pixel/studio build:deps
$ pnpm --filter @jolly-pixel/studio build:hosted
$ pnpm --filter @jolly-pixel/studio start
```

- `start` loads `packages/studio/.env` when it exists.
- To run it outside the repository, `pnpm --filter @jolly-pixel/studio deploy --prod <dir>`
  after `build:hosted` writes a folder that starts with `node node/start.ts`.
- On `SIGINT` or `SIGTERM` the server drops its connections, then closes.

## Environment variables

The server refuses to start on an invalid value. Relative folders resolve
against `packages/studio/`.

- `PORT` and `HOST`: the listening address, `127.0.0.1:3000` by default.
- `JOLLY_PROJECT`: the folder of a single project, served at `/`. `project` by
  default.
- `JOLLY_PROJECTS`: a folder of projects instead, served at `/p/<slug>/`. Set one
  of the two, not both. See [projects](./projects.md).
- `JOLLY_MASTER_PASSWORD`: what the first registration must give. Set it before
  the server is reachable; one under 12 characters logs a warning. See
  [the owner](./access.md#owner).
- `JOLLY_ALLOWED_HOSTS`: the public hostnames, comma-separated. Requests for any
  other `Host` are refused, except localhost and IP addresses.
- `JOLLY_TRUST_PROXY`: the proxy's addresses and CIDR ranges, comma-separated, or
  `true`. Without it, every user shares the proxy's rate limit and the session
  cookie is never `Secure`. With `true`, a client that sends its own
  `X-Forwarded-For` escapes the sign-in limits: prefer the addresses.
- `JOLLY_SOCKET_COMPRESSION`: `false` to send socket messages uncompressed, which
  is faster above about 20 Mbit/s. `true` by default.
- `JOLLY_TRUSTED_SIGN_IN_SECRET`: 32 characters or more, shared with an identity
  portal such as `@jolly-pixel/gate`. See [trusted sign-in](./trusted-sign-in.md).
- `JOLLY_S3_BUCKET`, `JOLLY_S3_PREFIX`, `JOLLY_S3_ENDPOINT`,
  `JOLLY_S3_PATH_STYLE` and `AWS_*`: keep the assets in a bucket. See
  [storage](./storage.md).
- `JOLLY_LOG_LEVEL`, `JOLLY_LOG_TRANSPORT` and `JOLLY_LOG_TRANSPORT_OPTIONS`: what
  the server logs, and where it forwards it. See [logging](./logging.md).

## Reverse proxy

- Forward WebSocket upgrades on `/ws-sync`, or `/p/<slug>/ws-sync` with
  `JOLLY_PROJECTS`.
- Allow socket messages of up to 172 MB.
- Send `X-Forwarded-For` and `X-Forwarded-Proto`.
- Leave compression off: the server sends `.br` and `.gz` copies itself.
- With a trusted sign-in secret, refuse `/api/accounts/trusted` and
  `/p/*/api/accounts/trusted` from outside.

## Backups

- Stop the server, then copy the `JOLLY_PROJECT` or `JOLLY_PROJECTS` folder. It
  holds the projects and the accounts. A copy taken while the server runs can
  catch a SQLite file halfway through a write.
- While it runs, `GET /api/project/archive`, or `/p/<slug>/api/project/archive`,
  downloads one project as a `.zip`, for an account allowed to export. It leaves
  out the accounts.
