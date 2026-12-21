# PeerHighlightSync

Shares the selection and hover of a [`MeshHighlight`](../mesh-highlight/index.md) with the peers of a room, and draws theirs.

```ts
import * as network from "@jolly-pixel/network/client";
import { MeshHighlight } from "@jolly-pixel/three";
import { PeerHighlightSync } from "@jolly-pixel/three/network";

const client = new network.Client({ identity: { username } });
const room = client.room("my-room");
room.join();

const highlight = new MeshHighlight({ renderer, scene, camera });
const sync = new PeerHighlightSync({ room, highlight });
```

Every client must register the same id for the same object.

## Options

```ts
interface PeerHighlightSyncOptions {
  room: Room;
  highlight: MeshHighlight;
  selectionKey?: string; // "selection", presence field
  hoverKey?: string; // "hover", presence field
  hoverThrottleMs?: number; // 80
}
```

## Methods

### destroy(): void

Stops the sync and clears the remote marks. It does not leave the room.
