# Room adapters

Connect a `@jolly-pixel/network` room to the presence elements. Import them
from `@jolly-pixel/ui/network`. `@jolly-pixel/network` is an optional peer
dependency.

Every adapter has a `dispose()` that unsubscribes it and clears what it
published.

## `PeerRoster`

Publishes who is connected: the local peer first, and one entry per person.

```ts
const roster = new PeerRoster({
  room,
  publish: (peers) => {
    presenceElement.peers = peers;
  }
});
```

```ts
interface PeerRosterOptions {
  room: Room;
  publish: (peers: readonly PresencePeer[]) => void;
  log?: LogQueue; // receives "has joined" and "has left" lines
}
```

## `PeerMarkTracker`

Shares one local key, such as the selected layer, and publishes the remote ones
as [`PeerMarks`](./peer/marks.md#peermarks).

```ts
import { decodeString } from "@jolly-pixel/network/client";

const tracker = new PeerMarkTracker<string>({
  room,
  presenceKey: "layer",
  decode: decodeString,
  local: {
    read: () => selection.layerId,
    subscribe: (listener) => selection.subscribe("change", listener)
  },
  publish: (marks) => {
    panel.layerMarks = marks;
  }
});
```

```ts
interface PeerMarkTrackerOptions<TKey> {
  room: Room;
  presenceKey: string; // one per kind of mark
  decode: PresenceDecoder<TKey>; // a function or a zod schema
  local: {
    read(): TKey | null; // null: no mark
    subscribe(listener: () => void): () => void;
  };
  publish: (marks: PeerMarks<TKey>) => void;
}
```

`markedPeers(room, values)` pairs the values of your own `PresenceChannel` with
their peers, for marks that carry more than a key.

## `RoomFieldLocks`

The [field locks](./peer/marks.md#field-locks) of a room.

```ts
pane.fieldLocks = new RoomFieldLocks(room);
```

## `DriveSession`

Lets one peer drive a shared activity, such as playback, while others follow.

```ts
const session = new DriveSession({
  room,
  publish: (peers) => {
    presenceElement.peers = peers;
  },
  onJoinChange: (driverId) => {
    if (driverId !== null) {
      mirror(driverId);
    }
  }
});

session.drive();
```

```ts
interface DriveSessionOptions {
  room: Room;
  key?: string; // presence key, default "drive"
  publish: (peers: readonly PresencePeer[]) => void;
  onJoinChange: (driverId: string | null) => void;
  onDriverChange?: () => void;
}

interface DriveSession {
  readonly stance: DriveStance;
  readonly driverId: string | null;
  readonly driving: boolean; // this client drives
  readonly joinedId: string | null;
  drive(): void; // does nothing while a peer drives
  release(): void;
  join(): void; // follows the driver
  leave(): void;
  dispose(): void;
}

// The stance is one of:
// { kind: "alone" }
// { kind: "open" }, nobody drives
// { kind: "driving" }
// { kind: "following", driver, joined }
```
