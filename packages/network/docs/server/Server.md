# Server

`Server`
authenticates connections and routes room activity to extensions.

```ts
import { PresenceOnlyExtension, Server } from "@jolly-pixel/network";

const server = new Server();
server.register(new PresenceOnlyExtension("lobby"));
```

## Constructor

```ts
interface ServerOptions {
  logger?: Logger;
  rights?: RightsMap;
  defaultRole?: string;
  auth?: AuthenticationProvider;
  admits?: RoomAdmission;
  roomGraceMs?: number;
  limits?: RoomLimits;
  validateOutbound?: boolean;
}
```

`new Server(options?)` configures logging, [access](./Access.md), grace periods,
and room limits.

```ts
interface RoomLimits {
  profileLength?: number;
  presenceLength?: number;
  resumeLength?: number;
  resyncIntervalMs?: number;
}
```

Lengths count JSON characters, and bytes by their byte length. A join whose
profile (default `16_384`), presence (default `1_048_576`) or `resume` (default
`16_384`) is past its limit is refused with an `error` envelope. A presence
update past the limit is refused the same way, and a server profile update
past it is dropped. `resyncIntervalMs` (default `1_000`) coalesces the resyncs
a member requests inside it into one at its end.

`validateOutbound` defaults to `true`. With `false`, rooms name each outbound
message from its tags (`MessageParser.identify`) without validating it, and
drop a message no tag names. A server running in the browser uses it to skip
checking the messages it produces itself.

## Methods

### `register(extension): void`

Mounts a static room at `extension.id`.

### `authenticate(attempt): Promise<PeerIdentity | null>`

Resolves a trusted identity or `null`.

### `connect(connection, identity): ServerConnection`

`connection` is how the server reaches the client:

```ts
interface ClientConnection {
  readonly id: string;
  sendFrame(frame: Frame, options?: SendOptions): void;
  close(code: number, reason: string): void;
}

interface SendOptions {
  compress?: boolean;
}
```

The server encodes every message it sends once per broadcast, with
[`encodeFrame`](../protocol/Messages.md#frames): a string, or a `Uint8Array`
when the message holds bytes. Extension hooks receive the client as a
`ClientHandle`, `{ id, send }`, whose `send` encodes its argument.
`SendOptions` come from the extension's send and reach `sendFrame` unchanged.
`compress: true` asks the transport to compress a binary frame that reaches its
threshold; text frames follow the transport's own rule.

Returns a session with `receive(raw)` and `close()`.
Activity is ordered per connection and room. `receive` handles a message
before it returns, and returns nothing, when the room has no activity pending
and its handling is synchronous. Otherwise it returns a promise that settles
once the message is handled.

`close()` drops later activity, waits for the activity already queued, then
leaves every room, so peers receive `peer-left`. It waits at most 10 seconds:
past that, the client leaves its rooms while stuck activity keeps running,
and a join still waiting is refused. Calling it again before it settles
returns the same promise.

A `join` carrying `replaces: clientId` closes that connection with
`4002` and the reason `"replaced"` (`REPLACED_CLOSE_REASON`), and waits for it
to leave its rooms before joining, when it is open and authenticated as the
same subject. A client sends it on reconnect, naming its previous connection.

### `replaceRights(rights, defaultRole?): void`

Swaps the rules of the [rights table](./Access.md#rights) for every room.
Later checks use the new rules; connected sessions keep their role. Members
whose role lost `$join` leave their rooms once their in-flight activity
drains: each receives a `denied` envelope for `$join` and the others
`peer-left`. The remaining members keep the rights of their last `sync`;
revoke a subject to make it join again under the new rules. Throws a
`TypeError` when the server was built without rights or `rights` is empty.

### `revoke(subject): void`

Blocks further activity, then requests reauthentication after in-flight work drains.

### `disconnect(subject): void`

Blocks further activity, then closes every connection of `subject` with
`4401` and the reason `"disconnected"` (`DISCONNECTED_CLOSE_REASON`) after
in-flight work drains. The client reads it as a refusal and stops reconnecting.

### `updateProfile(subject, patch): void`

Merges `patch` into the server-owned profile of every connection of `subject`, so
rooms it joins later carry it. After in-flight work drains, each room it is in
sends `peer-profile` to every member, the subject's own connections included.

### `close(): Promise<void>`

Disposes rooms and workers. Await it; close transport resources too.

## Dynamic rooms

`useRoomResolver(resolver)` handles unknown names on join. Return
`{ extension, onEvict?, graceMs?, readOnly? }` or `null`; promises are
supported.

`readOnly: true` caps every message right in that room at `read`, whatever
the rights table says: members still join and update presence, their sync
reports `read` for each message event, and their messages are denied. The
extension must declare an inbound message protocol, or the join is refused
with `UngatedExtensionError`.

Empty resolved rooms expire after `roomGraceMs` (default `30_000` ms).
Eviction awaits `onEvict`, then `dispose()`.

A join cancels pending eviction or waits for active eviction.
`settled(roomName?)` waits for eviction already running.
