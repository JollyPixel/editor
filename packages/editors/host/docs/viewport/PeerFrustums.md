# PeerFrustums

Actor component that draws every remote peer's camera frustum, labelled with
the peer's username and tinted with its profile color. It comes from
`@jolly-pixel/editor.host/viewport`, the entry for 3D editors.

```ts
const frustums = world
  .createActor("peer-frustums")
  .addComponentAndGet(PeerFrustums, {
    room,
    camera: orbitCamera.threeCamera as THREE.PerspectiveCamera,
    teleport: (pose) => orbitCamera.teleport(pose)
  });

frustums.teleportTo(clientId);
```

## Options

```ts
interface PeerFrustumsOptions {
  room: Room;
  camera: THREE.PerspectiveCamera;
  teleport: (pose: PeerFrustumPose) => void;
  visibility?: EditorVisibility;
  follow?: PeerFollow;
  people?: PeopleFilter;
}
```

`camera` is the local camera, published to the peers of `room`. It is attached
on `awake()`, so create the actor before the scene awakes.

`visibility` defaults to [`EditorVisibility.page`](./EditorVisibility.md).
While it reads hidden, peers stop seeing the local frustum; it reappears at
the camera's current pose once the editor is visible again. Remote frustums
keep updating either way.

`teleport` moves the local camera to a pose. `PeerFrustumPose` comes from
`@jolly-pixel/three/network`.

`follow` defaults to `PeerFollow.page`. While it names a person who is in the
room:

- The component calls `teleport` with their camera pose at once, then glides
  to each new pose they share: about 80 ms of smoothing, one `teleport` and
  one `world.invalidate()` per frame until it arrives.
- Their frustum is hidden locally, whatever its distance to the camera, until
  the follow ends or they leave the room.
- Their pointer is drawn over the canvas with their name, in their color.
- Peers stop seeing the local frustum, which would only trail theirs. It
  reappears at the camera's current pose once the follow ends or they leave
  the room.
- Peers see a dot in the local color on the name box of the followed
  person's frustum.

A peer someone in the room follows shares where its pointer is over the
canvas under the `pointer` presence key, at most every 50 ms, and `null`
once it leaves or the last follower stops; a peer nobody follows shares
nothing. The point is
measured from the centre of the canvas in half-heights, so it lands on the
same part of the scene in a canvas of another shape; it is not drawn when it
falls outside the local canvas.

While the component is awake, `follow.mirrors` is `true`.

`people` defaults to `PeopleFilter.page`. The frustums of the people it hides are not
drawn. Following and `teleportTo` still reach them.

A frustum closer than 1.5 units to the local camera is hidden, and fades in up
to 5 units.

## Properties

```ts
worldScale: number;
```

Scales the frustums and both fade distances, `1` by default. An editor whose
scene size varies, such as a model viewer, sets it from the size of what it
shows. It throws a `RangeError` unless the value is a finite number above `0`.

## Methods

```ts
teleportTo(clientId: string): void;
```

Calls `teleport` with the peer's last published pose. When the peer has
published none, it waits up to 5 seconds for one, checked on each `update`,
unless another call comes first.

Destroying the actor removes every frustum.

A remote pose change or a joining peer calls `world.invalidate()`, so a
runtime that [renders on demand](./EditorRuntime.md#methods) draws it.
