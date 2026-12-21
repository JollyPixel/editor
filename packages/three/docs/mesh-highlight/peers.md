# Peer selection and hover

`PeerHighlights` holds what remote peers select and hover. [`MeshHighlight`](./index.md) creates one as `highlight.peers` and draws it.

```ts
highlight.peers.select("peer-a", "crate");
highlight.peers.hover("peer-b", "building");
```

Feed it from any transport, or use [`PeerHighlightSync`](../network/selection.md) with `@jolly-pixel/network`. Every client must register the same object ids.

## Methods

### select(peerId, objectId): void

### hover(peerId, objectId): void

Each peer has at most one selected and one hovered object. `null` clears it.

### replace(role, marks): void

Applies every `"selection"` or `"hover"` mark at once, as `[peerId, objectId]` pairs. Peers left out are cleared.

```ts
highlight.peers.replace("selection", [
  ["peer-a", "crate"],
  ["peer-b", "building"]
]);
```

### removePeer(peerId): void

Clears both marks and releases the peer's color.

### selectedObject(peerId): string | null

### hoveredObject(peerId): string | null

### selectors(objectId): readonly string[]

### hoverers(objectId): readonly string[]

Return the peers on an object, earliest first.

### peerColor(peerId): string

## Events

`change` fires when a mark changes, with `{ peerId, role, objectId, previousObjectId }` in `detail`. `role` is `"selection"` or `"hover"`.

## Colors

By default, each peer gets one of eight colors from its id. To use the colors of your presence list instead:

```ts
new MeshHighlight({
  renderer,
  scene,
  camera,
  peers: new PeerHighlights({
    colorAllocator: createListedColorAllocator(() => presence.peers)
  })
});
```

Peers are matched by `clientId`. For anything else, implement `PeerColorAllocator`.

## Culling

Peer highlights outside the camera view are not drawn. `maxDistance` (`Infinity`) also drops the distant ones:

```ts
highlight.visibility!.maxDistance = 40;
```

Pass `visibility: false` to `MeshHighlight` to disable culling.

## Chips

A highlight shows the color of one peer. Pass `chips: true`, or set `highlight.chips.enabled`, to show a badge per peer above an object selected by several.
