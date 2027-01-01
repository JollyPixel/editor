# Highlight rendering

## Modes

The `mode` of [`MeshHighlight`](./index.md) applies to every object:

- `"outline"` draws overlays attached to each object, with optional xray. This is the default.
- `"highlight"` draws blurred edges in a postprocess pass, with an optional glow. Suited to many colors at once.
- `"highlightJfa"` draws rings with a stable pixel width in a postprocess pass.

An object gets one highlight, in this priority order:

1. Local selection.
2. Peer selection.
3. Local hover or emphasis.
4. Peer hover.

## Techniques

Set a technique on one object when registering it. It applies whatever the mode:

```ts
highlight.register("hero", heroMesh, { technique: "silhouette" });
```

- `"outline"`: the edges of a mesh.
- `"boundingBox"`: the box around a mesh or group. Used when a technique does not support the target.
- `"silhouette"`: thick contour of a mesh or group, as seen from the camera.
- `"boxSilhouette"`: same, for `BoxGeometry` meshes only.

### Custom technique

Register a factory, then use its `id` as a technique:

```ts
highlight.overlayRegistry.register({
  id: "dashed-outline",
  supports: (target) => target instanceof THREE.Mesh,
  create: (target, options) => new HighlightOutline({
    target: target as THREE.Mesh,
    ...options,
    dashed: true
  })
});
```

`create` returns a `HighlightOverlay`.

## Render the scene yourself

By default `highlight.render()` renders the scene. When the application already does, pass `renderScene: false` so that `render()` only places the overlays:

```ts
const highlight = new MeshHighlight({
  renderer,
  scene,
  camera,
  renderScene: false
});
```

The `"highlight"` and `"highlightJfa"` modes always render the scene.

## Standalone overlays

Each overlay also works without `MeshHighlight`:

```ts
const box = new HighlightBoundingBox({
  target: group,
  color: "#ffffff",
  fillOpacity: 0.08
});

box.update();
box.dispose();
```

- `HighlightOutline`: recreate it when the geometry changes.
- `HighlightBoundingBox`: call `update()` when the descendants change.
- `HighlightMeshSilhouette`, `HighlightBoxSilhouette` and `HighlightGroupSilhouette`: call `update(cameraWorldPosition)` every frame.
- `MergedHighlightOverlay`: outlines many meshes in one draw call. Takes `parent` and `targets`; recreate it when a target moves.

### computeLocalBoundingBox(target, options?): THREE.Box3

Returns the bounds of the meshes under `target`, in its local space, without the highlight overlays. `options.include` filters out objects along with their children.

### isHighlightOverlay(object): boolean

Tells whether an object was added by a highlight. Use it to skip overlays when walking the scene.

## Screen-space silhouettes

Pass `rendererFactory: (context) => new SilhouetteRenderer(context)` to `MeshHighlight` and register targets with `technique: "silhouette"`. Call `highlight.render()` after drawing the scene, with its depth buffer still active. The renderer adds a two-pixel outer ring to the current framebuffer. It never clears or redraws your scene. Other techniques use object overlays.

The mask combines visible mesh geometry, including overlapping parts and merged blocks. It follows holes and concave edges and ignores material transparency. Touching selections share a perimeter. Set `appearance.xray` to draw through occluders. Dispose the highlight when finished.

## Standalone passes

`HighlightPass` and `HighlightPassJfa` are the postprocess passes behind the modes. Use them directly to highlight single instances of an `InstancedMesh`.

```ts
const pass = new HighlightPass(renderer, scene, camera);
pass.entries = [
  { target: mesh, color: "#ff6644", priority: true },
  { target: instances, instanceId: 12, color: "#ffcc00" }
];

renderer.setAnimationLoop(() => pass.render());
```

```ts
interface HighlightEntry {
  target: THREE.Object3D;
  color: THREE.ColorRepresentation; // pure black is not visible
  priority?: boolean; // draw over the other entries
  isolated?: boolean; // separate ring, not available with instanceId
  instanceId?: number;
}
```

`render()` draws the whole frame: call it instead of `renderer.render()`.
