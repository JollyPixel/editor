# SQLite architecture

`SqliteDatabase` opens one database file. `ReplicatedDatabase` adds a copy of it
in another storage, the replica.

## One queue of work

```mermaid
flowchart TB
    Timer["Timer"] --> Upload["Upload the new changes"]
    Upload --> Checkpoint["Empty the WAL once it is large"]
    Checkpoint --> Maintenance["Compact the older files"]
```

- The steps never overlap: a checkpoint during an upload would lose track of what
  was sent.
- A failed upload delays the next one. Failed maintenance does not.

Code: `src/ReplicatedDatabase.ts`, `src/ReplicaMaintenance.ts`.

## The WAL outlives the database

- SQLite deletes the WAL when its last connection closes, and the next upload
  would then send the whole database again.
- `#walKeeper` is a second connection that keeps the WAL until the last changes
  are uploaded.
