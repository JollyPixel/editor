# Peer frustums

Show where the other people in a room are looking from.

## PeerFrustumSync

Publishes the pose of the local camera and draws a [`PeerFrustum`](#peerfrustum) for each peer.

```ts
import * as network from "@jolly-pixel/network/client";
import { PeerFrustumSync } from "@jolly-pixel/three/network";

const client = new network.Client({ identity: { username } });
const room = client.room("my-room");
room.join();

const sync = new PeerFrustumSync({ room, parent: scene });
sync.attach(camera);

renderer.setAnimationLoop(() => {
  sync.update();
  renderer.render(scene, camera);
});
```

### Options

```ts
interface PeerFrustumSyncOptions {
  room: Room;
  parent: THREE.Object3D; // where frustums are added
  presenceKey?: string; // "frustum", presence field
  throttleMs?: number; // 50
  hideWithin?: number; // 0, hide frustums closer than this
  fadeWithin?: number; // 0, fade frustums closer than this
  label?: (clientId: string, profile: PeerMetadata) => string | undefined; // the username
  color?: (clientId: string, profile: PeerMetadata) => THREE.ColorRepresentation; // frustum.color
  shows?: (clientId: string, profile: PeerMetadata) => boolean; // () => true, whether to draw a peer
  frustum?: Omit<PeerFrustumOptions, "displayName">;
  requestFrame?: () => void; // called when a frustum changed, for on-demand rendering
}
```

### Properties

```ts
sharing: boolean; // true, whether peers see the local camera
worldScale: number; // 1, scales the frustums and the hide and fade distances
```

Set `sharing` to `false` while the view is hidden.

### Methods

#### attach(source): void

Sets the object whose pose is published. Throws when one is already attached.

#### detach(): void

Stops publishing. Remote frustums stay visible.

#### update(): void

Publishes the pose if it changed and updates the fading. Call it once per frame.

#### peerPose(clientId): PeerFrustumPose | undefined

Returns the last pose of a peer, for example to move the local camera there.

#### refreshColors(): void

Calls the `color` callback again for every peer.

#### refreshVisibility(): void

Calls the `shows` callback again for every peer, for example once the local camera follows one of them. A peer it hides keeps its pose.

#### showWatchers(watchers): void

Draws a dot on each frustum for every peer watching it. `watchers` maps a client id to the ids watching it. Needs the `color` callback.

#### destroy(): void

Stops the sync and removes the remote frustums.

## PeerFrustum

The wireframe camera shape, usable without a network. It points down its local `-Z` axis.

```ts
import { PeerFrustum } from "@jolly-pixel/three";

const frustum = new PeerFrustum({
  color: "#43aa8b",
  displayName: "Alice",
  showNameBox: true
});

frustum.position.copy(remotePosition);
frustum.quaternion.copy(remoteQuaternion);
scene.add(frustum);
```

```ts
interface PeerFrustumOptions {
  fov?: number; // 50, vertical, in degrees
  aspect?: number; // 16 / 9
  depth?: number; // 1.5, distance of the far rectangle
  near?: number; // depth * 0.2, between 0 and depth
  color?: THREE.ColorRepresentation; // "#43aa8b"
  showApex?: boolean; // false, draw lines from the origin
  displayName?: string; // no label when omitted
  showNameBox?: boolean; // false, draw the name on a colored chip
}
```

`color`, `displayName`, `showNameBox`, `opacity` and `watcherColors` can change at any time. Call `dispose()` when done.

`PeerFrustum.Defaults` holds the defaults. Changing it affects frustums created afterward.
