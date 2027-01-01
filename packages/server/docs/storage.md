# Storage

A project lives in its folder. The server can also keep its assets, with a copy
of its history and settings, in an S3 bucket.

> [!WARNING]
> The accounts, memberships, share links and audit stay on the disk only, which
> still needs its [backups](./hosting.md#backups).

## Set up a bucket

The service must support `If-None-Match: *` on uploads.

- `JOLLY_S3_BUCKET`: the bucket. The other variables need it.
- `JOLLY_S3_PREFIX`: the folder of the bucket to use, its root by default.
- `JOLLY_S3_ENDPOINT`: the URL of the service, AWS by default.
- `JOLLY_S3_PATH_STYLE`: `true` for a service that expects the bucket in the path
  of its URLs.
- `AWS_REGION`, `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`: as with the AWS
  CLI. Shared AWS files and instance roles work too.

The credentials need `s3:ListBucket` on the bucket, and `s3:GetObject`,
`s3:PutObject`, `s3:DeleteObject` and `s3:AbortMultipartUpload` on its objects.
Without `s3:ListBucket`, projects do not open.

> [!CAUTION]
> Give each server its own prefix, and stop a server before another takes over its
> prefix. Two servers on one prefix overwrite each other's assets and history.

## What to expect

- A project is covered from the first time it opens with the bucket set. Its
  history is copied within about a second of an edit.
- An empty bucket is filled from the project's `.jollypixel/events.db`. Open a
  project that has none, such as a fresh clone, once without the bucket first.
- Change assets through the studio only. Edits made in the bucket are not
  imported, and a file deleted there stays missing until its asset is next saved.
- While the bucket cannot be reached, open projects keep recording edits on disk
  and write them once it answers. Previews, downloads and exports can fail, and no
  other project opens.
- When the bucket's history is ahead of the disk's, the project takes the
  bucket's and moves its own to
  `.jollypixel/events.db-litestream/replaced-<time>/`.

## Recovery

To move a server or replace a lost disk, start it with the same bucket and prefix
on an empty `JOLLY_PROJECTS` folder, or an empty `JOLLY_PROJECT` folder of the
same name.

- Set `JOLLY_MASTER_PASSWORD` first: without the accounts, the first one to
  register owns the server.
- Every project comes back, except the archived and deleted ones. To bring an
  archived one back, set `"archived"` to `false` in
  `records/<project id>.json` before starting.
- This runs at each start, so a project whose folder was deleted by hand comes
  back too. Delete projects in the studio.
- A project whose name is taken comes back under its id.
- One that cannot be created is reported, and tried again at the next start.
- When the bucket cannot be read, a server holding projects starts without looking
  for lost ones, and a server holding none does not start.

## Embedding

`backend.projectStorage` takes an `S3ProjectStorage`. The caller that opens it
closes it, after the server:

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

Only `bucket` is required. `<prefix>/projects/<project id>/` holds `assets/` and
`events/`, and `<prefix>/records/` the records.

### Another storage

Implement `projectStorage` to keep projects somewhere else. A project's id stays
the same when it is renamed or archived.

- `assets(projectId)` returns the `AssetSource` of a project.
- `events(projectId)` returns the `ReplicaClient` its event log is copied to, with
  the `ReplicatedDatabase` of `@jolly-pixel/sqlite`.
- `saveRecord(record)` keeps the slug and the project file. It is called when the
  project opens, changes its settings, or is renamed, archived, restored or
  deleted.
- `records()` lists the saved records as `readable`, and as `unreadable` the key and
  error of each one it could not read, which the server logs.
- `remove(projectId)` deletes everything kept for a project. It is called when a
  deleted project is removed for good, and tried again at the next daily check if
  it rejects. It is also called once after a failed import, where a rejection is
  only logged. Taking a project off a `list` hosting keeps its assets.
