# Server

`JollyServer` is a complete HTTP server. `ServerBackend` is the same back-end
for a process that already has one.

## JollyServer

```ts
import { NO_SHELL_PREFERENCES } from "@jolly-pixel/server";
import {
  JollyServer,
  Project,
  ServerSettings
} from "@jolly-pixel/server/node";

const settings = ServerSettings.parse(process.env);

const server = await JollyServer.open({
  hosting: settings.hosting(process.cwd()),
  openProject: (root) => Project.open(root, {
    packages: {
      searchFolders: ["./packages/assets", "./packages/editors"]
    },
    template: {
      version: 1,
      editors: ["@jolly-pixel/editor.voxel-map"],
      kinds: {
        "@jolly-pixel/asset.voxel-map": {}
      }
    }
  }),
  shell: "./studio/dist",
  allowedHosts: settings.allowedHosts,
  compression: settings.compression,
  backend: {
    preferences: NO_SHELL_PREFERENCES,
    trustProxy: settings.trustProxy,
    trustedSignInSecret: settings.trustedSignInSecret,
    accounts: {
      masterPassword: settings.masterPassword
    }
  }
});
await server.listen(settings.port, settings.host);
```

- `openProject` decides where editor and kind packages resolve from
  (`packages`) and which project file a new project starts with (`template`).
- `shell` holds the built `index.html`, the `project-manifest.json` of the
  packages it was compiled with and the editor pages under `editors/<name>/`.
  A project listing a package missing from that manifest does not open.
- `backend.seed` holds the assets a new project starts with.
- `backend.projectStorage` keeps the assets outside the project folders, and
  copies the rest of each project. See [storage](./storage.md#embedding).
- `backend.preferences` holds the shell's preference scopes.
- `backend.logger` receives what the server logs, stdout by default. See
  [logging](./logging.md#embedding).

## ServerBackend

Mount `middleware`, which calls `next()` for a request it does not answer, and
`attach()` the HTTP server to receive its WebSocket upgrades:

```ts
import http from "node:http";
import { BuiltPlayer } from "@jolly-pixel/game/node";
import { NO_SHELL_PREFERENCES } from "@jolly-pixel/server";
import {
  Project,
  ProjectHosting,
  ServerBackend
} from "@jolly-pixel/server/node";

const player = new BuiltPlayer("./studio/dist");
const backend = await ServerBackend.open({
  hosting: ProjectHosting.single("./my-game"),
  openProject: (root) => Project.open(root),
  player,
  playPage: player,
  preferences: NO_SHELL_PREFERENCES
});

const httpServer = http.createServer((request, response) => {
  backend.middleware(request, response, () => {
    response.statusCode = 404;
    response.end();
  });
});
backend.attach(httpServer);
httpServer.listen(3000);
```

In a Vite plugin, pass `backend.middleware` to `server.middlewares.use()` and
`server.httpServer` to `attach()`.

## Managing a running server

Both classes give the process that embeds them access without an account:

- `projects.statuses()`: each project's folder, and why it cannot open.
- `projects.remove(slug)`: closes a project, then deletes it as the owner would.
- `accounts`: the server's `Accounts`, to create the owner or open sessions.

## Environment variables

`ServerSettings.parse(env)` reads the
[environment variables](./hosting.md#environment-variables) into typed properties,
which the first example passes on. It throws a `TypeError` listing every invalid
variable.

- `hosting(base)` returns the `ProjectHosting`. Relative folders resolve against
  `base`.
- `projectStorage()` opens the `S3ProjectStorage`, or returns `undefined` without a
  bucket. The S3 client reads the `AWS_*` variables itself.
