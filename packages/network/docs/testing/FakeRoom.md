# FakeRoom

A `Room` with no server or socket, for unit tests of code that takes a room,
imported from `@jolly-pixel/network/testing`. It records what the code under
test does and lets the test play the server.

```ts
import { FakeRoom } from "@jolly-pixel/network/testing";

const room = new FakeRoom<MyCommand, MyServerMessage>({ rights: { fill: "read" } });

room.send({ action: "stroke" });
room.sent; // [{ action: "stroke" }]

room.receive({ type: "snapshot", data });
room.addPeer("bob", { presence: { cursor: 4 } });
```

## `new FakeRoom<TClientMessage, TServerMessage>(options?)`

- `id`: default `"fake"`.
- `clientId`: default `"local"`. Pass `null` for a room the server has not
  admitted yet.
- `role`: default `"default"`.
- `profile`: default `{}`.
- `rights`: default `{}`.
- `right`: what `can(event)` returns for an event `rights` does not list,
  default `"write"`. A real room returns `"void"` there.

`clientId`, `profile`, `rights` and `right` stay assignable.

## What it records

- `sent`: every payload given to `send()`.
- `presencePatches`: a JSON copy of every patch given to `updatePresence()`.
  `presence` holds them merged.
- `joins`, `leaves`, `resyncs`: how many times each method was called. None of
  them emits an event, and `resumeWith()` does nothing.

## Playing the server

- `receive(message)` emits `message`.
- `admit(rights?)` sets `clientId` to `"local"` when it was `null`, emits
  `rights`, then `sync` with the current peers.
- `changeRights(rights)` emits `rights` only.
- `deny(event, { reason?, seq?, requestId? })` emits `denied`. `reason`
  defaults to `"denied"`.

`admit` and `changeRights` take a `RoomRights` map, which replaces `rights`, or
a single `Right`, which empties `rights` and becomes `right`.

## Peers

- `addPeer(clientId, { role?, profile?, presence? })` adds a peer and emits
  `peer-joined`. The role defaults to `"default"` and the profile to
  `{ username: clientId, peerId: clientId }`.
- `seedPeer(clientId, options?)` adds the same peer without an event, as a
  member the next `admit()` lists.
- `removePeer(clientId)` emits `peer-left`.
- `patchPeerPresence(clientId, patch)` and `patchPeerProfile(clientId, patch)`
  merge the patch into the peer and emit `peer-presence` or `peer-profile`.
  With the room's own `clientId` they patch `presence` or `profile`; an unknown
  `clientId` is ignored.
- `asPeer()` returns the room as another member sees it.

`fakePeer(clientId, options?)` builds the same `Peer` alone. Every event is
also reachable through `emit()`, for one this page has no method for.
