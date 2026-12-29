# Projects

`ProjectHosting` decides which projects a server hosts and where the server
keeps its own state, such as the accounts.

## Hosting

### `ProjectHosting.single(root)`

Serves one project at `/`. The server's state shares the project's
`.jollypixel/` folder.

### `ProjectHosting.folder(directory)`

Serves each subfolder holding a `.jollypixel/project.json` at
`/p/<folder name>/`. A folder added while the server runs answers without a
restart. The server's state lives in `<directory>/.jollypixel/`.

### `ProjectHosting.list(state, folder)`

Serves the folders listed in `<state>/projects.json` at `/p/<slug>/`, wherever
they are on disk. Projects created through the API go to `folder`. Its
`registry` is a `ProjectList`, which emits `changed` after each of its writes:

- `add(root)` lists an existing project, under a slug made from its folder name.
- `createAt(root, fill)` creates a project in an empty folder of your choice.

A listed folder without a project file is hidden until the file is back.

## Opening and closing

A project opens on its first request or socket and closes after 10 minutes with
neither. Set `idleMs` to change the delay, or to `null` to keep projects open.

## Project storage

A project lives in its folder unless `projectStorage` keeps its assets, with a
copy of its event log and project file, elsewhere. The id it is given stays the
same when the project is renamed or archived:

- `assets(projectId)` returns the `AssetSource` of a project.
- `events(projectId)` returns the `ReplicaClient` its event log is
  copied to, with the `ReplicatedDatabase` of `@jolly-pixel/sqlite`.
- `saveRecord(record)` keeps the slug and the project file, and `records()` lists
  them. A record is saved when the project opens, changes its settings, or is
  renamed, archived, restored or deleted.
- `remove(projectId)` deletes everything kept for a project. It is called when a
  deleted project is removed for good, and tried again at the next daily check
  if it rejects. It is also called once after a failed import, where a rejection
  is only logged. Taking a project off a `list` hosting keeps its assets.

What to expect:

- The `.jollypixel/` folder keeps the project file and the event log, which
  also holds the current content of every asset. An empty storage is filled
  from that log when the project opens.
- Changes made directly in the storage are not imported. A file deleted there
  stays missing until its asset is next saved.
- Files already in the project folder are not copied. Open a project that has no
  event log yet, such as a fresh clone, once without `projectStorage`.
- A project without its `events.db` gets it back from the storage when it opens.
  One whose log is behind the storage takes the storage's, and its own is moved to
  `.jollypixel/events.db-litestream/replaced-<time>/`.
- Downloading an archived project rebuilds its assets from the log and leaves
  the storage alone.

### Recovery

When it starts, the server creates again every project the storage has a record of
and it no longer holds, except the archived and deleted ones:

- A project whose folder was deleted by hand comes back. Delete it through the
  server instead.
- A project whose name is taken comes back under its id.
- One that cannot be created is reported, and tried again at the next start.
- With `single` hosting, only the project named like the folder comes back.

When the storage cannot be read, a server holding projects starts without looking
for lost ones, and a server holding none does not start.

The accounts, memberships and audit are not in the storage. After a recovery, the
first account to register owns the server.

### S3

`S3ProjectStorage` keeps projects in a bucket: `<prefix>/projects/<project id>/`
holds `assets/` and `events/`, and `<prefix>/records/` the records. The caller that
opens it closes it, after the server:

```ts
import {
  JollyServer,
  S3ProjectStorage
} from "@jolly-pixel/server/node";

await using projectStorage = await S3ProjectStorage.open({
  bucket: "my-assets",
  prefix: "games",
  endpoint: "https://s3.example.com",
  pathStyle: true
});
await using server = await JollyServer.open({
  ...options,
  backend: {
    ...options.backend,
    projectStorage
  }
});
```

- Only `bucket` is required. Without `endpoint`, the service is AWS.
- The region and the credentials come from the `AWS_*` variables or the shared
  AWS files, as with the AWS CLI.
- Two servers must not share a bucket and prefix: they would overwrite each
  other's assets and events.

## Owner and visitors

The first account to register owns the server and is an admin of every project.
Only the owner creates, imports, renames, archives or deletes projects.

`GET /api/projects/` answers everyone, with the projects each may know about:

- a visitor sees the projects with `access.listed` set, except invite-only ones;
- a signed-in account also sees the projects it belongs to or asked to join;
- the owner sees every project, and the archived ones.

## Archiving and deleting

With `folder` hosting, both move the project to
`<directory>/.jollypixel/archives/<id>/`. An archived project stays there until
the owner restores or deletes it. A deleted one is removed for good after
`ARCHIVE_RETENTION_DAYS` (30).

With `list` hosting, deleting only takes the project off the list, nothing can
be archived, and renaming changes the slug but not the folder.

## Export and import

The `.zip` holds the assets and the settings that move with a project: game,
physics, loop, layers, links, kind options, kind filter and description. Roles,
join mode, listing, snapshot delays and audit retention stay with the server.

An import drops the settings of kinds the server lacks, and refuses an archive
whose settings are invalid with 400 `invalid-settings`.
