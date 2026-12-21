# Peer frustums

`PeerFrustum` is a wireframe camera shape. `PeerFrustumSync` publishes an
attached object's pose through `@jolly-pixel/network` and creates one frustum
for each remote pose.

## Standalone frustum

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

The shape points down local `-Z`. `PeerFrustum` extends `THREE.Group`. Its
lines are 2 pixels wide at any distance, with a dark outline, and the parts
hidden behind scene geometry are drawn thinner and dimmer. A raycast hits the
lines only when the raycaster has a `camera`, which `setFromCamera` sets.

| Option | Default | Purpose |
|---|---:|---|
| `fov` | `50` | Vertical field of view in degrees |
| `aspect` | `16 / 9` | Width-to-height ratio |
| `depth` | `1.5` | Far rectangle distance in world units |
| `near` | `depth * 0.2` | Near rectangle distance; must be above `0` and below `depth` |
| `color` | `"#43aa8b"` | Wireframe and label accent |
| `showApex` | `false` | Connect the origin to the near rectangle |
| `displayName` | none | Create a billboard label |
| `showNameBox` | `false` | Draw the name on a chip filled with `color`, in dark or white text, whichever reads better |

`color`, `displayName`, `opacity`, and `showNameBox` can be assigned after
construction. The label is as wide as the name, up to 3.2 world units; a
longer name is shortened with an ellipsis.
`watcherColors` (default empty) draws one dot per color after the name, for
the peers looking through this frustum; reading it returns a copy.
The `label` property is `null` until a display name is provided. Call
`removeFromParent()` and `dispose()` during teardown.

`PeerFrustum.Defaults` contains the process-wide defaults used by new
instances.

`PeerFrustumLabel` is also exported for standalone labels. Its constructor
requires `displayName` and `color`; `showNameBox` defaults to `false`. Those
three fields, `opacity` and `watcherColors` are assignable properties. It extends `THREE.Sprite`
and exposes `dispose()`.

## Sync room presence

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

| Option | Default | Purpose |
|---|---:|---|
| `room` | required | Room used for presence |
| `parent` | required | Parent for remote frustums |
| `presenceKey` | `"frustum"` | Presence field for poses |
| `throttleMs` | `50` | Minimum delay between changed pose reports; `0` reports every change |
| `hideWithin` | `0` | Distance from the source below which a frustum is hidden |
| `fadeWithin` | `0` | Distance from the source below which a frustum fades toward hidden |
| `label` | profile `username`, or `"Guest"` | Resolve a remote display name |
| `color` | `frustum.color` | Resolve a remote color per peer |
| `frustum` | `{}` | Shared `PeerFrustum` options except `displayName` |
| `requestFrame` | none | Called after a remote pose shows, hides or removes a frustum, so a host rendering on demand draws it |

The sync assigns no color of its own. Without a `color` callback every peer
gets `frustum.color`, falling back to `PeerFrustum.Defaults.color`; the
callback overrides it per peer. `@jolly-pixel/three` ships no palette, so
resolve peer colors with your own allocator (`createDefaultColorAllocator()`
covers the common case).

Call `update()` once per render tick. It publishes after a position or
quaternion component changes by more than `1e-4` and the throttle interval has
elapsed. A pose read inside the interval is kept and published when it ends,
so the resting pose reaches peers even when no frame follows, as with a
runtime rendering on demand. `detach()` drops that pending pose.

## Proximity fade

A frustum you stand inside reads as noise on screen, so `update()` fades each
peer by its distance to the attached source: opaque at `fadeWithin` and beyond,
ramping linearly to hidden at `hideWithin`. Both default to `0`, which leaves
every frustum opaque; opt in by setting them. A pose landing next to the source
fades on arrival rather than on the next tick, and `detach()` restores full
opacity.

The fade drives `PeerFrustum.opacity`, which spans the wireframe and its label,
clamps to `0..1`, and turns the line materials transparent below `1`.

## World scale

```ts
sync.worldScale = modelRadius;
```

`worldScale` (default `1`) scales every remote frustum and its label, and
multiplies `hideWithin` and `fadeWithin`. Set it when the scene's size is not
in the units the frustum options were chosen for, such as a viewer framing
models of any size. A value that is not a finite number above `0` throws a
`RangeError`.

`peerPose(clientId)` returns a copy of the last pose applied to a peer, or
`undefined` for an unknown peer, one whose pose is missing or malformed, and
one that has left. Use it to move a local camera onto a peer's viewpoint.

`sharing` (default `true`) controls whether peers see this client's frustum.
Setting it to `false` drops a pending pose, withdraws the presence key so peers
hide the frustum, and makes `update()` report nothing; remote frustums keep updating.
Setting it back to `true` publishes the attached source's current pose at
once, moved or not. Turn it off while the view is hidden, so peers do not
see a pose that no longer follows anyone.

`concealedPeer` (default `null`) names one client whose frustum stays hidden
at any distance, through new poses and `detach()`; `peerPose()` still answers
for it. Set it while the local camera rides that peer's pose, and back to
`null` to show the frustum again at its current pose.

`showWatchers(watchers)` takes, per watched client id, the client ids
watching it, and sets each frustum's `watcherColors` from the color callback;
a client left out loses its dots. It draws nothing without a color callback.

`detach()` stops local pose reports but leaves remote frustums visible.
`refreshColors()` reruns the color callback for current peers, and does
nothing when no callback was given. `destroy()`
detaches, removes room listeners, and disposes remote frustums.

The entry point exports `PeerFrustumPose` and
`decodePeerFrustumPose(value)`. The decoder returns `undefined` unless the
value contains numeric position `x`, `y`, `z` fields and quaternion `x`, `y`,
`z`, `w` fields. A missing or malformed remote pose hides its frustum.

The related exported types are `PeerFrustumOptions`, `PeerFrustumDefaults`,
`PeerFrustumLabelOptions`, `PeerFrustumSyncOptions`, and `PeerFrustumPose`.
