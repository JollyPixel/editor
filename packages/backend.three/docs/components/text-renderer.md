# TextRenderer

Draws extruded 3D text from a three.js typeface font. For flat text on the
screen, use the [UI](../ui/ui-renderer.md).

```ts
import { AssetReference } from "@jolly-pixel/asset";
import { FontAssetType, TextRenderer } from "@jolly-pixel/backend.three";

const roboto = new AssetReference("roboto", FontAssetType);

const title = actor.addComponentAndGet(TextRenderer, {
  asset: roboto,
  text: "Hello World",
  size: 2,
  material: { color: "#ffcc00" }
});

title.configure({ text: "Score: 100" });
```

The scene must [declare the font](../assets.md#using-an-asset).

## Options

```ts
interface TextRendererOptions {
  asset?: AssetReference<Font>;
  font?: Font | null; // a loaded font, instead of asset
  text?: string; // "", "\n" starts a new line
  size?: number; // 1
  depth?: number; // 0.2
  align?: "left" | "center" | "right"; // "center"
  curveSegments?: number; // 12
  bevel?: boolean; // false
  bevelThickness?: number; // 0.05
  bevelSize?: number; // 0.02
}
```

`material`, `castShadow` and `receiveShadow` work as in
[MeshRenderer](./mesh-renderer.md#options).

## Methods

### configure(options): this

Changes the options it is given. Set the `font` property to change the font.
