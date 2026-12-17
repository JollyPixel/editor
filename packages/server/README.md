HTTP and WebSocket server for projects and accounts

## 📌 About

The back-end of JollyPixel projects. It hosts one project at `/`, or a folder
of projects under `/p/<slug>/`, and serves each one over HTTP and WebSocket:
its asset server, members, share links, audit log, game builds and `/api/`
routes. Accounts belong to the server, not to a project.

- `@jolly-pixel/server`: what the browser and the server share. Route tables,
  request and reply schemas, the project and editor manifests and the registry
  of preference scopes. It imports no Node.js builtin.
- `@jolly-pixel/server/client`: browser clients for the golem chat, the
  studio requests and the open-assets channel.
- `@jolly-pixel/server/node`: the server itself.
- `@jolly-pixel/server/testing`: helpers for the server's specs and the
  studio's.

## 💃 Getting Started

This workspace-private package is never published. The studio depends on it:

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

### Standalone

`JollyServer` is an HTTP server that answers the API and serves a built shell:

```ts
import { NO_SHELL_PREFERENCES } from "@jolly-pixel/server";
import {
  JollyServer,
  Project,
  ProjectHosting
} from "@jolly-pixel/server/node";

const server = await JollyServer.open({
  hosting: ProjectHosting.folder("./games"),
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
  backend: {
    preferences: NO_SHELL_PREFERENCES
  }
});
console.info(`Listening on ${await server.listen(3000, "127.0.0.1")}`);
```

The shell folder holds the built `index.html`, the `project-manifest.json` of
the packages it was compiled with and the editor pages under `editors/<name>/`.
A project that lists an editor or kind package missing from that manifest does
not open.

### Inside another HTTP server

`ServerBackend` is the same back-end without the HTTP server. Mount its
`middleware`, which calls `next()` for any request it does not answer, and
`attach()` it to receive the WebSocket upgrades:

```ts
import http from "node:http";
import { NO_SHELL_PREFERENCES } from "@jolly-pixel/server";
import {
  BuiltPlayer,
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
`server.httpServer` to `attach()`. The studio's dev server does this.

## 🗂️ Projects

`ProjectHosting` decides which projects the server hosts and where its own
state lives:

- `ProjectHosting.single(root)` serves one project at `/`. The server's state
  shares the project's `.jollypixel/` folder.
- `ProjectHosting.folder(directory)` serves each subfolder holding a
  `.jollypixel/project.json` at `/p/<folder name>/`. A folder added while the
  server runs answers without a restart. The server's state lives in
  `<directory>/.jollypixel/`.
  Archived and deleted projects keep their folder in
  `<directory>/.jollypixel/archives/<id>/`, beside an `archive.json` that
  holds their name and, for a deleted one, when it goes for good: after
  `ARCHIVE_RETENTION_DAYS` (30). The server purges them when it starts, then
  once a day, except with `inMemory`. A purged project's memberships and tokens
  are kept while a project file or `archive.json` that may hold the same id
  cannot be read; the next purge tries again.
- `ProjectHosting.list(state, folder)` serves the project folders listed in
  `<state>/projects.json` at `/p/<slug>/`, wherever they are on disk.
  `ProjectList.add(root)` lists an existing project under its folder name,
  made unique. A project created through `/api/projects/` goes to `folder`.
  `ProjectList.createAt(root, fill)` creates one in an empty folder the
  caller picks. A create lists the project only once `fill` has written its
  folder, so a failed fill lists nothing.
  Deleting a project only removes it from the list, no project can be
  archived, and renaming changes its slug, not its folder. A listed folder
  that lost its project file is hidden until the file is back. The list file is read on every call, so a change
  another process writes answers without a restart. Its `registry` is the
  `ProjectList`, which emits `changed` after each write it makes.

The server's state holds the accounts. The first account to register owns the
server: it is an admin of every project, and only it creates, imports, renames,
archives or deletes projects through `/api/projects/`. While the server has no owner,
`POST /api/accounts/register` registers it outside any project, so a server
without projects can be claimed. Once it has one, that route answers 409
`server-claimed`. `login`, `logout` and `me` under `/api/accounts/` work
outside any project too, and answer an `Account` without a role.

`GET /api/projects/` answers without a session too. Its `claimed` field says
whether the server has an owner. A visitor sees the
projects whose `access.listed` is `true` in their project file and whose join
mode is not `"invite"`, with their `access`: its `join` mode, `listed` and
`description`. A signed-in account also sees the
projects it belongs to or asked to join, and the owner sees every project.
`archives` lists the archived and deleted projects for the owner, and is empty
for anyone else. `removal` tells what deleting a project does: `"archive"` keeps
it among them, `"unlist"` only takes it off the list.
A visitor creates an account through the `register` route of a listed
project, under `/p/<slug>/api/accounts/`.

A project opens on its first request or socket and closes after 10 minutes
without one (`idleMs`, `null` to keep it open). `openProject` opens it: the
caller decides where its editor and kind packages resolve from and which
project file a new project starts with (`template`).

`JollyServer.projects` and `ServerBackend.projects` are a `ProjectHost`: they
manage the hosted projects without an account, for a process embedding the
server. `remove(slug)` closes an open project, then deletes it as the owner
would, and `statuses()` gives each project's folder and why it cannot open.
Their `accounts` are the server's `Accounts`, through which such a process
creates the owner and opens its sessions.

The server reads nothing next to its own files and ships no editor list. The
caller also passes the assets that seed a new project (`seed`), the built
shell, the shell's preference scopes and the player that builds game exports.

## ⚙️ Configuration

`ServerSettings` is the only reader of environment variables. It throws a
`TypeError` listing every invalid one:

```ts
import { ServerSettings } from "@jolly-pixel/server/node";

const settings = ServerSettings.parse(process.env);
const hosting = settings.hosting(process.cwd());
```

- `PORT`, `HOST`: where to listen. `settings.port` and `settings.host` carry
  them to `listen()`.
- `JOLLY_PROJECT`: the folder of a single project, resolved against the base
  passed to `hosting()`.
- `JOLLY_PROJECTS`: a folder of projects instead. Set one of the two, not both.
- `JOLLY_MASTER_PASSWORD`: the password the first registration must give,
  passed on as `accounts.masterPassword`.
- `JOLLY_ALLOWED_HOSTS`: comma-separated hostnames accepted on a WebSocket
  upgrade, besides localhost and IP addresses (`allowedHosts`).
- `JOLLY_TRUST_PROXY`: `true`, or comma-separated proxy addresses and CIDR
  ranges whose `X-Forwarded-For` and `X-Forwarded-Proto` the API believes
  (`trustProxy`). Prefer the addresses: with `true`, a client that sends its
  own `X-Forwarded-For` picks the address the login and registration
  throttles count against.
- `JOLLY_SOCKET_COMPRESSION`: `false` to send socket messages uncompressed
  (`compression`).
- `JOLLY_TRUSTED_SIGN_IN_SECRET`: at least 32 characters, to open the
  [trusted sign-in](#trusted-sign-in) route (`trustedSignInSecret`).

## 🌐 Routes

Each project answers these paths at `/`, or under `/p/<slug>/` with
`ProjectHosting.folder` and `ProjectHosting.list`:

- `/ws-sync`: the WebSocket of the asset server and presence. Its
  `studio-requests` room carries a golem's request, a profiler capture or
  a snapshot, to a studio of the golem's owner: the one that most recently
  reported holding the target (an open asset, or Play with profiler). A
  snapshot goes to the owner's most recent studio when none holds the
  asset, since the studio's preview page can render it. The golem gets the
  studio's answer, or an error when no such studio is open, when it leaves,
  or when it does not answer in time: `studioRequestTimeoutMs(body)`, a
  little more than the `studioCaptureTimeoutMs(frames)` the studio gives its
  own capture, or than `STUDIO_SNAPSHOT_TIMEOUT_MS` (30 s) for a snapshot.
  No other account's studio, and no guest, takes part.
- `/api/accounts/`: registration, sign-in and sessions.
- `/api/project/`: the signed-in account's rights, the project's settings and
  sections, and the archive download. Every member reads the sections, among
  them `links`: at most 8 distinct `http` or `https` addresses, stored in
  their normalized form and edited with `studio.$settings`.
- `/api/shares/`: share links, opened under `/view/`.
- `/api/audit/`: the audit log, the actors it names, and a CSV export of
  the rows a filter matches.
- `/api/game/`: game builds and exports.
- `/api/preferences/`: the account's preferences, read at once and replaced
  one scope at a time.
- `/api/golem/tokens/`: tokens that let an AI agent join the project, and
  their avatars.
- `/api/invitations/`: the project's invitation links, which only its admins
  list, create and revoke. A link is the project's URL with an `invitation`
  query parameter; `POST register`, `POST login` and `POST join` under
  `/api/accounts/` take its token as `invitation`.
- `/project-manifest.json`, `/editors/<name>/` and `/play/`: the project's
  manifest and pages.

With `ProjectHosting.folder` and `ProjectHosting.list`, `/` redirects to the
`/projects/` page, and `/api/projects/` lists, creates, imports, renames,
archives and deletes the hosted projects. `/api/projects/archives/<id>`
restores, downloads or deletes an archived one.

The archive download holds every asset plus the settings that move with the
project: the start scene, physics, the hidden asset kinds, the kind options,
the lobby description and the project links. Roles, join mode, listing,
snapshot delays and audit retention stay with the server. Importing an
archive restores those settings, leaving out kinds and kind packages the
server lacks, and refuses an archive whose settings are invalid with 400
`invalid-settings`.

### Trusted sign-in

With `trustedSignInSecret` set, `POST /api/accounts/trusted` lets a trusted
host, such as an identity portal that signs users in with an external
provider, open sessions without a password. Without the secret, the route
does not exist. The host sends the secret as `Authorization: Bearer <secret>`
and a JSON body:

- `username`: the account to sign in, case ignored.
- `create`: `true` to create a new account with that name, which has no
  password; a taken name answers 409 `username-taken`, so the host never
  signs someone into an account it did not create for them. Defaults to
  `false`, which signs an existing account without a password in and
  answers 404 for an unknown name.
- `invitation`: `{ token, emails? }`, in a project's route only. `token` is
  the credential of an invitation link, and `emails` the addresses the
  host's provider vouches for. The account joins with the invitation's role
  if it is not a member yet, whatever the join mode, or its waiting request
  is approved with that role, and the link is spent. A member keeps its role
  and the link stays. An unknown, spent or expired link answers 404
  `invitation-not-found`, and a link bound to an address not in `emails` 403
  `invitation-refused`, both before creating anything.

The server-wide route, at `/api/accounts/trusted` with `ProjectHosting.folder`
and `ProjectHosting.list`, signs the account in with no project. A project's
route, under `/p/<slug>/` or at `/` for a single project, also brings the
account into the project: by the invitation when there is one, otherwise by
the project's join mode, refusing to create an account for an invite-only
project.

The reply sets the session cookie and carries
`{ status, created, account }`: 201 when the account was created, 200
otherwise, and 202 with `status: "pending"` while the access request waits.
The route never signs in an account that has a password, the owner included
(403 `refused`), so neither the secret nor the host's own records open an
account someone protects with a password. It also refuses to create an
account before the server has its owner (409). The host forwards the `Set-Cookie`
header to the browser; it sends `X-Forwarded-Proto: https` from an address in
`trustProxy` for the cookie to be `Secure`.

Keep the route out of public reach: the reverse proxy in front of the server
should refuse `/api/accounts/trusted` and `/p/*/api/accounts/trusted` from
outside, and only the trusted host should know the secret.

## 🧪 Testing helpers

`@jolly-pixel/server/testing` runs a back-end on a free port of `127.0.0.1`,
for the server's specs and the studio's:

```ts
import { ACCOUNTS_URL_PATH } from "@jolly-pixel/accounts";
import { PROJECT_URL_PATH } from "@jolly-pixel/server";
import { listenBackend } from "@jolly-pixel/server/testing";

await using backend = await listenBackend(project, {});
const page = backend.browser();
await page.client.register("Alice", "p".repeat(43));

const response = await page.fetch(new URL(`.${PROJECT_URL_PATH}`, backend.url));
```

- `listenBackend(project, options)` serves one open `Project` in memory, with
  open registration and the `"member"` default role unless `join` and
  `defaultRole` say otherwise. A request the back-end does not answer gets a
  `418` (`PASSED_ON_STATUS`). It returns the `url`, `accountsUrl` and
  `socketUrl` to reach it.
- `browser(accountsUrl)` returns an `AccountsClient` and a `fetch` that share a
  cookie jar. `signedInSocket(socketUrl, browser)` opens a WebSocket with that
  jar's cookies.
- `voxelMapProject`, `voxelMapEditor`, `createDist` and `listen` build editor
  page fixtures, resolving `@jolly-pixel/asset.voxel-map` from this package's
  install.

## ✨ Contributors guide

Read the [contributing guide][contributing] before submitting a change, and the
workspace's `AGENTS.md` for where a concern's code goes.

Run these commands from the monorepo root:

```bash
$ pnpm --filter @jolly-pixel/server test
$ pnpm --filter @jolly-pixel/server lint
```

The studio's `test/api/` specs drive the audit, preferences and project routes
through the shell's API clients.

> [!CAUTION]
> Include tests when adding a feature or fixing a bug.

## 📃 License

MIT

<!-- Reference-style links -->

[contributing]: ../../CONTRIBUTING.md
