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
}
```

`camera` is the local camera, published to the peers of `room`. It is attached
on `awake()`, so create the actor before the scene awakes.

`visibility` defaults to [`EditorVisibility.page`](./EditorVisibility.md).
While it reads hidden, peers stop seeing the local frustum; it reappears at
the camera's current pose once the editor is visible again. Remote frustums
keep updating either way.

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

Calls `teleport` with the peer's last published pose. It does nothing when the
peer has published none.

Destroying the actor removes every frustum.

A remote pose change or a joining peer calls `world.invalidate()`, so a
runtime that [renders on demand](./EditorRuntime.md#methods) draws it.
