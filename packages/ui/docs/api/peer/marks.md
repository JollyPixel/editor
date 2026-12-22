# Peer marks and field locks

## `PeerMarks`

An immutable map of which peers mark which key, such as the layer each peer
selected. [`PeerMarkTracker`](../network.md#peermarktracker) publishes one from
a room.

```ts
import { PeerMarks } from "@jolly-pixel/ui";

const marks = new PeerMarks<string>([
  [ada, "layer-1"],
  [lin, "layer-1"]
]);

node.badges = marks.badges("layer-1");
```

```ts
interface PeerMarks<TKey> extends Iterable<PeerMark<TKey>> {
  readonly size: number; // peers
  peersAt(key: TKey): readonly PresencePeer[];
  markedBy(clientId: string): TKey | undefined;
  keys(): IterableIterator<TKey>;
  badges(key: TKey): PeerBadge[]; // for a jolly-tree node, at most 3
  equals(other: PeerMarks<TKey>): boolean;
  filter(predicate: (key: TKey) => boolean): PeerMarks<TKey>;
  // Adds the local peer, which a tracker leaves out.
  prepend(peer: PresencePeer, key: TKey): PeerMarks<TKey>;
}

type PeerMark<TKey> = readonly [peer: PresencePeer, key: TKey];

interface PeerBadge {
  color: string;
  title: string;
}
```

## `PeerMarkSync`

Draws successive `PeerMarks` on a view, calling it only for peers that moved or
left.

```ts
import { PeerMarkSync } from "@jolly-pixel/ui";

const highlights = new PeerMarkSync<string>({
  hold: (peer, key) => highlight.select(peer.clientId, key),
  release: (clientId) => highlight.select(clientId, null)
});

highlights.apply(marks);
```

`apply(new PeerMarks())` releases every peer.

## Field locks

Set `fieldLocks` on a pane, and every field with a `path` below it is locked
while a remote peer edits it.

```ts
import { RoomFieldLocks } from "@jolly-pixel/ui/network";

pane.fieldLocks = new RoomFieldLocks(room);
```

```html
<jolly-number label="Width" path="map.width"></jolly-number>
```

Locks only affect the interface: two peers focusing a field at the same moment
can both edit it.

To use another transport, implement the port:

```ts
interface FieldLockSource {
  // The local peer first (self: true), then remote ones by clientId.
  editors(path: string): readonly PresencePeer[];
  claim(path: string): void; // replaces the previous claim
  release(path: string): void;
  subscribe(listener: () => void): () => void;
}
```
