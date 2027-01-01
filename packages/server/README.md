HTTP and WebSocket server for projects and accounts

## 📌 About

The back-end of JollyPixel projects. It hosts one project, or a folder of
projects under `/p/<slug>/`, and serves each one's assets, members, share
links, audit log, game builds and HTTP API. Accounts belong to the server, not
to a project.

- `@jolly-pixel/server`: the API contract and the clients, safe to import from
  browser code.
- `@jolly-pixel/server/node`: the server itself.
- `@jolly-pixel/server/testing`: runs a back-end in memory on a free port, for
  the specs of the packages that talk to it. Start from `listenBackend()`.

## 💃 Getting Started

This workspace-private package is never published. Add it as a dependency:

```json
{
  "dependencies": {
    "@jolly-pixel/server": "workspace:*"
  }
}
```

Consumers load the built `dist/` output, so run
`pnpm --filter @jolly-pixel/server build` after a change.

## 👀 Usage example

```ts
import { NO_SHELL_PREFERENCES } from "@jolly-pixel/server";
import {
  JollyServer,
  Project,
  ProjectHosting
} from "@jolly-pixel/server/node";

const server = await JollyServer.open({
  hosting: ProjectHosting.folder("./games"),
  openProject: (root) => Project.open(root),
  shell: "./studio/dist",
  backend: {
    preferences: NO_SHELL_PREFERENCES
  }
});
const url = await server.listen(3000, "127.0.0.1");
console.info(`Listening on ${url}`);
```

`shell` is the folder of the built studio. The server ships none of its own.

## 📚 Documentation

Running a server:

- [Hosting](./docs/hosting.md): build, environment variables, reverse proxy and
  backups.
- [VPS](./docs/vps.md): the same on Linux, with systemd and Caddy.
- [Logging](./docs/logging.md): the log level, and forwarding logs elsewhere.
- [Storage](./docs/storage.md): keeping projects in an S3 bucket.
- [Projects](./docs/projects.md): hosting one or several projects, and what
  archiving and deleting do.
- [Access](./docs/access.md): the owner, roles, invitations, share links and agent
  tokens.

Building on it:

- [Server](./docs/server.md): `JollyServer`, and `ServerBackend` inside another
  HTTP server.
- [Trusted sign-in](./docs/trusted-sign-in.md): letting an identity portal open
  sessions.

The HTTP routes and their schemas are declared in `src/<concern>/api.ts`.

## ✨ Contributors guide

Read the [contributing guide][contributing] before submitting a change, and
[AGENTS.md](./AGENTS.md) for where a concern's code goes.

Run these commands from the monorepo root:

```bash
$ pnpm --filter @jolly-pixel/server test
$ pnpm --filter @jolly-pixel/server lint
```

> [!CAUTION]
> Include tests when adding a feature or fixing a bug.

## 📃 License

MIT

<!-- Reference-style links -->

[contributing]: ../../CONTRIBUTING.md
