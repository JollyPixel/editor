# ReplicatedDatabase

A [`SqliteDatabase`](./SqliteDatabase.md) copied to another storage while it is used, and restored from it when its file is missing. It writes the Litestream LTX format through [`@platformatic/sqlite-js-stream`](https://github.com/platformatic/sqlite-js-stream).

```ts
import { ReplicatedDatabase } from "@jolly-pixel/sqlite";
import { S3ReplicaClient } from "@platformatic/sqlite-js-stream-s3";

await using replicated = await ReplicatedDatabase.open("./state/levels.db", {
  client: new S3ReplicaClient({
    bucket: "my-backups",
    prefix: "levels"
  }),
  onError: (error) => console.error(error)
});
replicated.database.exec("CREATE TABLE IF NOT EXISTS levels (name TEXT NOT NULL)");
```

- One process at a time may replicate to a `client`'s prefix.
- Commits do not wait for the replica: a machine lost for good loses the last second or so.
- Every change of the file must go through `database`. Do not run `PRAGMA wal_checkpoint` or turn `wal_autocheckpoint` back on: each would upload the whole database again.

### `ReplicatedDatabase.open(location, options)`

Compares the file with the replica, then opens it:

- No file, or an empty one: the replica is restored, or a new database starts when the replica is empty too.
- A file behind its replica, such as one put back from an old backup: it is moved aside and the replica is restored. `setAside` gives the folder it went to.
- Otherwise the file is kept, and an emptied replica is filled again from it.

It rejects when the replica cannot be read, without creating a database.

Options:

- `client`: a `ReplicaClient`, such as `S3ReplicaClient`. The caller closes the connections it uses.
- `onError(error)`: told the first failure of each outage. Syncing goes on by itself, waiting up to a minute between attempts. Also told when the replica cannot drop its older files: uploads go on, and the cleanup is tried again every 5 minutes.
- `syncIntervalMs`: `1000` by default. Nothing is sent while nothing changes.
- `closeTimeoutMs`: the longest wait for the last sync when it closes, `10000` by default.

### `database`

The open `SqliteDatabase`.

### `setAside`

The folder holding the replaced local database, or `null`. Nothing deletes it.

### `sync()`

Uploads the changes made so far, and rejects when it cannot.

### `[Symbol.asyncDispose]()`

Closes `database`, uploads its last changes and stops. A failure or a timeout goes to `onError`; the next `open` uploads what is missing.

## `replicationFolder(name)`

The name of the folder kept next to the replicated database `name`: `<name>-litestream`. Deleting it makes the next `open` take the replica over the file.
