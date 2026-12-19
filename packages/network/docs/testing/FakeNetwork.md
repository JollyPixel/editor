# FakeNetwork

Links several [`FakeRoom`](./FakeRoom.md)s for unit tests of code that shares
presence, imported from `@jolly-pixel/network/testing`. Presence moves between
the rooms synchronously.

```ts
import { FakeNetwork } from "@jolly-pixel/network/testing";

const network = new FakeNetwork();
const alice = network.connect("alice");
const bob = network.connect("bob");

alice.updatePresence({ cursor: 4 });
bob.peers.get("alice")?.presence; // { cursor: 4 }
```

## `connect(clientId: string): FakeRoom`

Returns a room for `clientId` with the `editor` role and the profile
`{ username: clientId, peerId: clientId }`. Rooms already connected get the new
peer and a `peer-joined` event; the new room lists them in `peers` without
events.

Its `updatePresence(patch)` also emits `peer-presence` on every other room, and
its `leave()` calls `disconnect`. `send(payload)` delivers nothing.

## `disconnect(room: FakeRoom): void`

Removes the room and emits `peer-left` on every other room.
