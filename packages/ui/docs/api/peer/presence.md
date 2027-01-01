# Presence elements

## `jolly-presence`

A list of the peers in a session, with their names.

```ts
const presence = document.querySelector("jolly-presence");
presence.peers = [
  {
    clientId: "local",
    displayName: "Ada",
    color: "#f94144",
    self: true
  },
  {
    clientId: "remote",
    displayName: "Lin",
    color: "#43aa8b"
  }
];
```

```ts
interface PresenceElement {
  peers: Iterable<PresencePeer>;
  max: number; // default Infinity
  selectable: boolean; // remote peers become buttons
}

interface PresencePeer {
  clientId: string;
  displayName: string;
  color: string; // CSS colour
  self?: boolean; // the local peer
  peerId?: string; // picks the default avatar, default clientId
  avatar?: string; // image URL
  badge?: string; // short label after the name
  activity?: string; // such as "Placing trees"
  visitor?: boolean; // has no account
}

interface PresenceEvents {
  "jolly-peer-select": { clientId: string; };
}
```

- [`PeerRoster`](../network.md#peerroster) builds the list from a room.
- Parts: `summary`, `list`, `peer`, `peer-button`, `avatar`, `badge`,
  `overflow`.

## `jolly-presence-stack`

The same peers as a row of overlapping avatars, for a viewport corner. It has
the properties and events of `jolly-presence`, plus:

```ts
interface PresenceStackEvents {
  // Right click or menu key on a selectable peer.
  "jolly-peer-context-request": {
    clientId: string;
    x: number;
    y: number;
  };
}
```

- Parts: `stack`, `peer`, `peer-button`, `avatar`, `tooltip`, `activity`,
  `overflow`.
- `--jolly-presence-stack-size`: default `32px`.
- `--jolly-presence-stack-overlap`: default `8px`.

### `bindPresenceStack`

Keeps a stack in step with a store, and hides it while the local peer is alone.
Returns a function that stops it.

```ts
import { bindPresenceStack } from "@jolly-pixel/ui";

const unbind = bindPresenceStack(
  stack,
  presenceStore,
  (clientId) => teleportToPeer(clientId)
);

interface PeerListSource {
  readonly peers: readonly PresencePeer[];
  subscribe(
    event: "peersChange",
    listener: (peers: readonly PresencePeer[]) => void
  ): () => void;
}
```

## `jolly-avatar`

A peer's image, or a default portrait picked from the peer id.

```html
<jolly-avatar peer-id="peer-42"></jolly-avatar>
```

```ts
interface Avatar {
  peerId: string; // attribute peer-id
  color: string; // default: derived from peerId
  image: string; // image URL
  presence: "online" | "offline" | ""; // adds a dot
}
```

- Parts: `frame`, `image`, `portrait`, `presence`.
- `--jolly-avatar-size`: default `16px`.
- `--jolly-avatar-radius`: default `50%`.
- `--jolly-avatar-presence-ring`: default `--jolly-surface`.
