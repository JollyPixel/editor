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
  people?: PeopleFilter; // PeopleFilter.page, whose joins and leaves are logged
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

## Choosing who is shown

`PeopleFilter` holds whose cursors, selections and avatars a page draws.

```ts
import { PeopleFilter, VisibleRoom } from "@jolly-pixel/ui/network";

PeopleFilter.page.shown = "members"; // no visitor

const marks = new PeerMarkTracker({
  room: new VisibleRoom(room),
  ...options
});
```

```ts
type ShownPeople =
  | "everyone"
  | "members" // everyone but visitors, people without an account
  | "nobody";

class PeopleFilter {
  static readonly page: PeopleFilter;

  shown: ShownPeople; // "everyone"

  shows(peer: Pick<PresencePeer, "self" | "visitor">): boolean; // always true for the local peer
  watch(listener: () => void, signal: AbortSignal): void; // on every change
}
```

- `new VisibleRoom(room, filter?)` is the room without the people the filter hides:
  they are not in `peers`, and no `peer-*` event tells of them. It emits `sync` when
  the filter changes, and passes everything else through. Dispose it with its view.
- `new VisiblePeers(source, filter?)` is a `PeerListSource` without them, for
  `bindPresenceStack()`.

Give locks, peer names and `FollowedPeer` the room itself, so that they keep
working for someone hidden.

## Following a person

A page can follow one person: it goes where they are and shows what they show.
`PeerFollow.page` holds who, and the classes below read it.

### `PeerFollow`

```ts
import { PeerFollow } from "@jolly-pixel/ui/network";

PeerFollow.page.watch((personId) => {
  showFollowing(personId);
}, signal);

PeerFollow.page.personId = "ada"; // null stops following
```

```ts
class PeerFollow {
  static readonly page: PeerFollow;

  personId: string | null; // personKey() of the followed person
  readonly mirrors: boolean; // something on the page mirrors them
  readonly offersInEye: boolean; // a shell is connected

  watch(listener: (personId: string | null) => void, signal: AbortSignal): void;
  mirror(): () => void;
  join(personId: string): void;
  onJoin(listener: (personId: string) => void, signal: AbortSignal): void;
  connect(shell: PeerFollowShell): void;
  startInEye(personId: string): void;
}

interface PeerFollowShell {
  reportMirrored(mirrored: boolean): void;
  startInEye(personId: string): void;
}
```

- `watch()` calls the listener at once, then on every change.
- `mirror()` says that a view follows the person, until the function it returns
  is called.
- `join()` asks to go to a person once. The last join asked before anyone
  listens goes to the first `onJoin()` listener.
- `connect()` gives the app around the page. It is told when the page starts or
  stops mirroring, and `startInEye()` reaches it. Without one, `startInEye()`
  does nothing.

### `FollowedPeer`

`FollowedPeer` resolves the followed person to their connection in a room:

```ts
import { FollowedPeer } from "@jolly-pixel/ui/network";

const followed = new FollowedPeer(room);
followed.watch((clientId) => {
  showFollowed(clientId);
}, signal);
followed.dispose();
```

`watch()` gives the client id at once, then on every change; it is `null`
while nobody is followed or the person is not in the room. `clientId` reads
it. The second constructor argument takes two options:

- `follow`: the `PeerFollow` to read, `PeerFollow.page` by default.
- `publishing`: the presence key of what is followed. A person can have
  several connections in a room, one per editor that loads the asset. The one
  whose presence holds that key is named, and the name moves when another one
  starts publishing it. Without the key, or while none publishes it, the
  first connection is named and kept.

### `PeerWatchers`

`PeerWatchers` publishes the followed connection under the `watching`
presence key and reads who follows whom in the room:

```ts
import { PeerWatchers } from "@jolly-pixel/ui/network";

const watchers = new PeerWatchers(room, followed);
watchers.watch(() => {
  showWatched(watchers.watched, watchers.byWatched());
}, signal);
watchers.dispose();
```

- `watched` is `true` while a peer follows the local connection.
- `byWatched()` returns a new map from each followed client id to the client
  ids following it.
- `watch()` calls the listener at once, then whenever a peer starts or stops
  following. `dispose()` withdraws the key.

### `PeerMirror`

`PeerMirror` shares a piece of editor state, such as the active tool, and
takes the followed person's:

```ts
import { PeerMirror } from "@jolly-pixel/ui/network";

const mirror = new PeerMirror<{ tool: string; }>({
  room,
  decode: (value) => parseToolState(value),
  local: {
    read: () => ({ tool: tools.current }),
    subscribe: (listener) => tools.subscribe("change", listener)
  },
  adopt: (state) => tools.pick(state.tool),
  release: (own) => tools.pick(own.tool)
});
mirror.dispose();
```

- `local.read()` is published under the `mirror` presence key when the mirror
  is created and each time `local.subscribe` fires. Two states are the same
  when their JSON is.
- `decode` is a function returning `undefined` for an unusable value, or a
  zod schema.
- `adopt` receives the followed person's state when following starts, if they
  shared one, then each state they share. It must leave out what the local
  document does not hold.
- `arrivals` is optional. It subscribes a listener to the local document
  gaining content and returns the function that unsubscribes it. Each time it
  fires while following, `adopt` receives the followed person's state again,
  so a state left out earlier is taken once the document holds it. `adopt`
  must then be safe to call twice with the same state.
- `release` receives the state read just before following started, once
  following stops or the person leaves the room.
- `shared(clientId)` returns what a connection shares, or `undefined`. An
  editor uses it to go to a person's view once, without following them.
- `key` is the presence key, `"mirror"` by default. Give another one to a
  second mirror on the same room.

### `mirrorPanes`

`mirrorPanes()` mirrors the tabs of the dock panes:

```ts
import { mirrorPanes } from "@jolly-pixel/ui/network";

const release = mirrorPanes({ room });
```

- It shares the active pane of each group of the page's `jolly-dock-layout`
  under the `panes` presence key, and returns a no-op on a page without one.
  `layout` gives another layout.
- While a person is followed, their active panes show in the groups that hold
  them here, wherever those groups are docked. Nothing is saved: dock sizes,
  collapsed docks, floating windows and the stored layout stay the local
  ones.
- Once following stops, the panes that were active before come back.
