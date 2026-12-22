# Peer identity

```ts
import { peerIdentity, promptPeerIdentity } from "@jolly-pixel/ui";

const guest = await promptPeerIdentity({
  title: "Join voxel map",
  storageKey: "voxel-map:username"
});

const user = peerIdentity(account.username, account.id, account.avatar);
```

```ts
interface PeerIdentity {
  username: string;
  peerId: string;
  color: string; // always the same for one peerId
  avatar?: string;
}

function promptPeerIdentity(
  options: PromptPeerIdentityOptions
): Promise<PeerIdentity>;

interface PromptPeerIdentityOptions {
  title: string;
  storageKey: string;
  storage?: StorageAdapter; // default: sessionStorage
}

function peerIdentity(
  username: string,
  peerId?: string, // default: a new UUID
  avatar?: string
): PeerIdentity;
```

`promptPeerIdentity` asks once per tab. An empty answer gives `GUEST_USERNAME`
(`"Guest"`).

## Room profiles

From `@jolly-pixel/ui/network`:

- `toPeerProfileMetadata(identity, options?)`: the `profile` of a network
  `Client`. `{ observer: true }` keeps the peer out of rosters, marks and locks.
- `toPresencePeer(member)`: a room member as a
  [`PresencePeer`](./presence.md#jolly-presence).
- `localPeer(room)`: the local peer, with `self: true`.
- `peerProfileColor(clientId, profile)`: the colour of a peer.
- `personKey(peer)`: identifies the person behind several tabs.
- `formatPeerActivity(activity)`: such as `"Placing trees · 40%"`.
