# Hosting

## Static build

Build without an asset server and serve `dist/`:

```bash
$ pnpm --filter @jolly-pixel/studio build:static
```

## Hosted server

One Node.js process serves one project, or every project of a folder, behind a TLS reverse proxy. Build the workspace, then the studio, which compiles the shell and the editor pages in one Vite build, and start it:

```bash
$ pnpm -r build
$ pnpm --filter @jolly-pixel/studio build:hosted
$ pnpm --filter @jolly-pixel/studio start
```

To run it outside the workspace, `pnpm --filter @jolly-pixel/studio deploy --prod <dir>` after `build:hosted` writes a folder that starts with `node node/start.ts`. [vps.md](./vps.md) runs it from a clone on a Linux VPS behind Caddy instead.

`start` loads `.env` when the file exists and reads:

- `PORT` and `HOST`: the listening address, `127.0.0.1:3000` by default.
- `JOLLY_PROJECT`: the project folder, on a disk that survives restarts. The project answers at `/`.
- `JOLLY_PROJECTS`: a folder of projects instead, each one a subfolder holding `.jollypixel/project.json`. Set one of the two, not both. See [Several projects](#several-projects).
- `JOLLY_MASTER_PASSWORD`: see [Accounts](./accounts.md#master-password).
- `JOLLY_ALLOWED_HOSTS`: the public hostnames, comma-separated. The server refuses requests and WebSocket upgrades for any other `Host`, except localhost and IP addresses.
- `JOLLY_TRUST_PROXY`: `true`, or the proxy's addresses and CIDR ranges, comma-separated. The API then takes the client address from `X-Forwarded-For` and `https` from `X-Forwarded-Proto`. Without it, every user shares the proxy's rate limit and the session cookie is never `Secure`. Prefer the addresses: with `true`, a client that sends its own `X-Forwarded-For` escapes the sign-in limits.
- `JOLLY_SOCKET_COMPRESSION`: `false` to send socket messages uncompressed. Deflate is on by default: it saves time below about 20 Mbit/s and costs about 300 ms per model open above it.
- `JOLLY_TRUSTED_SIGN_IN_SECRET`: 32 characters or more, shared with an identity portal such as `@jolly-pixel/gate`, which then signs people in through `POST /api/accounts/trusted`. Refuse `/api/accounts/trusted` and `/p/*/api/accounts/trusted` from outside at the proxy. Without the variable, the route does not exist.
- `JOLLY_S3_BUCKET`: keeps the assets in this bucket instead of the project folders, with a copy of each project's history. See [Projects in a bucket](#projects-in-a-bucket).

The builds write a `.br` and a `.gz` copy next to every JavaScript, CSS, HTML, SVG, JSON and WebAssembly file of 1 KB or more, and the server sends the one the client accepts. The proxy does not need to compress these files again.

The proxy must forward WebSocket upgrades on `/ws-sync`, or `/p/<slug>/ws-sync` with `JOLLY_PROJECTS`, with messages of up to 172 MB: a file of 128 MB, the most an asset kind accepts, travels as base64 in one message. Changes made by hand to `.jollypixel/project.json` apply on restart. [Available editors](./project.md#editors) adds the editors of an updated studio to an existing project without one. On `SIGINT` or `SIGTERM` the server drops its connections, then closes the back-end.

Rooms live in process memory, events go to `node:sqlite` and clients keep WebSockets open, so the server needs a long-running Node 24 process with a persistent disk. Serverless platforms do not fit.

Play serves the player that `build:hosted` wrote to `dist/play/`, with the import map of the scripts the account opens written in. A game export (`GET /api/game/export`) ships the player from `dist/play/player.zip`, built to run without the studio. Rebuild the studio after changing the player or a runtime contribution. Every build also writes the offline play worker at `dist/play/sw.js`.

Back up through `GET /api/project/archive` (`/p/<slug>/api/project/archive` in a projects folder) with an account allowed to export, or copy the project folder while the process is stopped. A copy taken while it runs can catch the SQLite WAL files halfway through a write.

## Projects in a bucket

Set `JOLLY_S3_BUCKET` to keep the assets of every project, and a copy of its history and settings, in an S3 bucket, or in a compatible service that supports `If-None-Match: *` on uploads:

- `JOLLY_S3_PREFIX`: the folder of the bucket to use, its root by default. Give each server its own, and stop a server before another takes over its prefix: two servers on one prefix overwrite each other's assets and history.
- `JOLLY_S3_ENDPOINT`: the URL of the service, AWS by default.
- `JOLLY_S3_PATH_STYLE`: `true` for a service that expects the bucket in the path of its URLs.
- `AWS_REGION`, `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`: the usual AWS variables. Shared AWS files and instance roles work too.

The credentials need `s3:ListBucket` on the bucket, and `s3:GetObject`, `s3:PutObject`, `s3:DeleteObject` and `s3:AbortMultipartUpload` on its objects. Without `s3:ListBucket`, S3 does not say that a file is missing and projects do not open.

Each project's history is copied within about a second of an edit. A project is covered from the first time it opens with the bucket set. To move a server or replace a lost disk, start it on an empty `JOLLY_PROJECTS` folder, or an empty `JOLLY_PROJECT` folder of the same name, with the same bucket and prefix: every project comes back, except the archived and deleted ones. The same happens at each start for a project whose folder is gone, so delete projects in the studio, not on the disk. The files of archived projects stay in the bucket: set `"archived"` to `false` in `records/<project id>.json` before starting to bring one back.

The accounts, memberships, share links and audit stay on the disk only, which still needs its backups. Without them, the first account to register owns the recovered server: set `JOLLY_MASTER_PASSWORD` before starting it.

When the bucket cannot be reached, open projects keep recording edits on disk and write them to the bucket once it answers. A server without any project does not start. Until then, previews, downloads and exports can fail, and no other project opens.

Change assets through the studio only: edits made directly in the bucket are not imported, and the next save overwrites them. A file deleted from the bucket stays missing until its asset is next saved.

A project whose `.jollypixel/` folder holds an `events.db` fills the bucket when it opens. Without one, as in a fresh clone, open it once without the bucket first.

## Several projects

With `JOLLY_PROJECTS=<dir>`, each subfolder of `<dir>` that holds `.jollypixel/project.json` is a project, named by its folder: `<dir>/castle/` answers at `/p/castle/`. A folder added while the server runs answers without a restart. The server keeps its own state, the accounts among it, in `<dir>/.jollypixel/`; each project keeps its assets, events and audit in its own `.jollypixel/`.

A project opens on its first request or socket and closes after 10 minutes with neither. A project that fails to open, for instance because it lists an editor or kind package the studio build lacks, answers its pages with the reason and leaves the others running. The build compiles the packages of the studio's project file, which every new project starts from. Two folders with the same `id` in `project.json`, as a copied folder has, refuse to open the second until one of them gets a new `id`.

`/` sends the browser to the projects page, which lists the projects of the signed-in account and the ones awaiting an admin's approval. A project that cannot open shows the reason there instead of an Open button. The server owner sees every project and manages them from that page: New project and Import… open a dialog, and each project's ⋯ menu renames, archives or deletes it.

Inside a project, the button left of the Home tab names it. Its menu goes back to the projects page or opens another project of the account.

- A new project starts from the studio's project file and seed assets.
- An imported project starts from the studio's project file and holds the assets of the archive, without the seed. The archive is the one `/api/project/archive` exports. It also restores the project's settings, except roles, join mode, listing, snapshot delays and audit retention.
- Renaming a project changes its folder and its URL. Its members stay, and links to the old URL stop working.
- Archiving a project disconnects whoever is in it and moves it to the Archived list at the bottom of the projects page, where it stays until the owner restores or deletes it.
- Deleting a project moves it to the same list for 30 days, then removes it for good with its memberships, share links, invitations and agent tokens. Deleting an archived project starts its 30 days.
- Restoring a project brings back its members, settings and history, under another name when the old one is taken. Download gives the same `.zip` as `/api/project/archive`, which a project that cannot open does not have.

An archived project keeps its whole folder, in `<dir>/.jollypixel/archives/<id>/`, so it takes as much disk as before. The server removes the ones past their 30 days when it starts, then once a day. It never touches `<dir>/.jollypixel/trash/`, where earlier versions moved deleted projects: move a folder back to restore it, or delete it yourself.
