# BlockDefinition

What a block looks like and how it behaves. Pass it to
[`document.defineBlock()`](./VoxelDocument.md#blocks-and-groups) or to the
`blocks` option of `VoxelDocument`.

```ts
document.defineBlock({
  id: 2,
  name: "Stained glass",
  shapeId: "cube",
  defaultTexture: { col: 4, row: 1 },
  alphaMode: "blend",
  cullCoveredFaces: true
});
```

## Fields

```ts
interface BlockDefinition {
  id: number; // 1 or more, 0 is air
  name: string;
  shapeId: BlockShapeID;

  defaultTexture?: TileRef; // tile of every slot without its own
  faceTextures?: Partial<Record<TextureSlotKey, TileRef>>; // {}
  defaultBlocksetId?: string; // the first declared blockset

  alphaMode?: "opaque" | "mask" | "blend"; // "opaque"
  alphaCutoff?: number; // the view's alphaTest for "mask"
  side?: "front" | "double"; // "front" for opaque, "double" otherwise
  cullCoveredFaces?: boolean; // true for opaque, false otherwise
  materialGroup?: string;
  blendGroup?: string;

  collidable?: boolean; // true
  properties?: BlockProperties; // {}
}
```

- `shapeId` names a [built-in or custom shape](../guides/shapes.md). A block with
  an unknown shape is not drawn.
- Textures, transparency and groups are covered in
  [blocks and textures](../guides/blocks-and-textures.md).
- `defineBlock()` throws for id `0` and for invalid transparency settings.

## Custom properties

`properties` holds data for your game. The renderer never reads it.

```ts
document.defineBlock({
  id: 3,
  name: "Ice",
  shapeId: "cube",
  properties: { friction: 0.02, slippery: true }
});

document.blockPropertiesAt({ x: 4, y: 0, z: 2 })?.slippery;
```

Values are strings, booleans or finite numbers. Anything else is dropped.
