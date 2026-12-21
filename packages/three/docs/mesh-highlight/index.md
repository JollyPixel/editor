# MeshHighlight

Highlights the objects selected or hovered by the local user and by remote peers. Picking stays in the application.

```ts
import { MeshHighlight } from "@jolly-pixel/three";

const highlight = new MeshHighlight({
  renderer,
  scene,
  camera
});

highlight.register("crate", crateMesh);
highlight.register("building", buildingGroup);

highlight.hover("building");
highlight.select("crate");

renderer.setAnimationLoop(() => {
  highlight.update();
  highlight.render();
});
```

- [Rendering](./rendering.md): modes, techniques and standalone overlays.
- [Peers](./peers.md): remote selection and hover.

## Options

```ts
interface MeshHighlightOptions {
  renderer: THREE.WebGPURenderer;
  scene: THREE.Scene;
  camera: THREE.Camera;
  mode?: "outline" | "highlight" | "highlightJfa"; // "outline"
  renderScene?: boolean; // true, false when the application renders the scene
  appearance?: MeshHighlightAppearanceOptions;
  chips?: boolean; // false, show who selects an object
  peers?: PeerHighlights; // created when omitted
  visibility?: false | { maxDistance?: number; }; // peer culling
  overlayRegistry?: HighlightOverlayRegistry; // custom techniques
  rendererFactory?: MeshHighlightRendererFactory; // custom renderer
}
```

## Properties

```ts
mode: MeshHighlightMode;
appearance: MeshHighlightAppearance; // immutable, change it with configure()
visible: boolean; // true, false hides local and peer highlights but keeps the selection
readonly selected: string | null;
readonly hovered: string | null;
readonly emphasized: ReadonlySet<string>;
readonly peers: PeerHighlights;
readonly chips: PeerSelectionChips;
readonly visibility: PeerVisibility | null;
readonly overlayRegistry: HighlightOverlayRegistry;
```

## Methods

`select()` and `hover()` throw on an id that is not registered.

### register(id, target, options?): void

Makes an object available under `id`. `options.technique` overrides how this object is drawn, whatever the `mode`.

### replaceTargets(targets, options?): void

Registers every object of a `Map` by id, and unregisters the ids it leaves out. `options` is the same as for `register()`.

### unregister(id): void

### select(id): void

Selects one object. `null` clears the selection.

### hover(id): void

Hovers one object. `null` clears the hover.

### emphasize(ids): void

Highlights a group of objects with the hover style. Ids that are not registered are ignored. An empty list clears it.

### configure(appearance): void

Changes some [appearance](#appearance) fields and keeps the others.

### update(): void

Refreshes the culling of peer highlights. Call it once per frame.

### render(): void

Renders the scene and the highlights. Call it instead of `renderer.render()`.

### dispose(): void

Releases everything, including `peers`.

## Appearance

```ts
interface MeshHighlightAppearanceOptions {
  selected?: {
    color?: THREE.ColorRepresentation; // "#ffffff"
    opacity?: number; // 1
  };
  hovered?: {
    color?: THREE.ColorRepresentation; // "#8ab4f8"
    opacity?: number; // 0.35, also used by peer hovers
  };
  xray?: boolean; // false, draw through other geometry
  occludedOpacityScale?: number; // opacity factor of the hidden part, with xray
  xrayDepthWrite?: boolean; // false, visible part keeps writing depth, with xray
  renderOrder?: number;
  outline?: {
    linewidth?: number; // 1, CSS pixels for outlines, world units for silhouettes
  };
  bounds?: {
    fillOpacity?: number; // 0
  };
  highlight?: {
    edgeThickness?: number; // 1
    edgeGlow?: number; // 0
    downSampleRatio?: number; // 2
  };
  highlightJfa?: {
    ringThickness?: number; // 2
    borderThickness?: number; // 1
    isolatedFillOpacity?: number; // 0.15, fill of hovered objects
  };
}
```

`occludedOpacityScale`, `xrayDepthWrite` and `renderOrder` only apply to silhouettes. `highlight` and `highlightJfa` configure the mode of the same name, which ignores `xray`.

## Events

- `selectionChange` and `hoverChange` are plain events: read `selected` and `hovered`.
- `change` fires on every change, with `{ kind, objectIds }` in `detail`.

```ts
highlight.addEventListener("selectionChange", () => {
  console.log("selected", highlight.selected);
});
```
