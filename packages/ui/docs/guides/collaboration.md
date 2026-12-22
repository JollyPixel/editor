# Collaboration

Show who is connected, what they selected and which field they edit, over a
`@jolly-pixel/network` room.

## 1. Name the local user

```ts
import { promptPeerIdentity } from "@jolly-pixel/ui";
import { toPeerProfileMetadata } from "@jolly-pixel/ui/network";

const identity = await promptPeerIdentity({
  title: "Join voxel map",
  storageKey: "voxel-map:username"
});

const client = new Client({
  profile: toPeerProfileMetadata(identity)
});
```

With accounts, use [`peerIdentity`](../api/peer/identity.md) instead.

## 2. Show who is connected

```ts
import { PeerRoster } from "@jolly-pixel/ui/network";

const stack = document.querySelector("jolly-presence-stack");
const roster = new PeerRoster({
  room,
  publish: (peers) => {
    stack.peers = peers;
  }
});
```

For a list with names, use
[`jolly-presence`](../api/peer/presence.md#jolly-presence).

## 3. Mark what each peer selected

```ts
import { decodeString } from "@jolly-pixel/network/client";
import { PeerMarkTracker } from "@jolly-pixel/ui/network";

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

Show them as badges in a tree:

```ts
const node: TreeNode = {
  id: layer.id,
  label: layer.name,
  badges: this.layerMarks.badges(layer.id)
};
```

## 4. Lock the field a peer is editing

```ts
import { RoomFieldLocks } from "@jolly-pixel/ui/network";

const pane = document.querySelector("jolly-pane[key=inspector]");
pane.fieldLocks = new RoomFieldLocks(room);
```

```ts
html`
  <jolly-number
    label="Roughness"
    path=${`material:${material.id}:roughness`}
    .value=${this.#roughness.value}
    @jolly-change=${this.#roughness.commit}
  ></jolly-number>
`;
```

Build `path` from model ids, so every client computes the same one. A field
without a `path` never locks.

Without `@jolly-pixel/network`, implement
[`FieldLockSource`](../api/peer/marks.md#field-locks) over your transport.
