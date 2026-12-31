# ModelRenderer

Draws a 3D model and plays its animations. Several actors can use the same
model.

```ts
import { AssetReference } from "@jolly-pixel/asset";
import { ModelAssetType, ModelRenderer } from "@jolly-pixel/backend.three";

const knight = new AssetReference("knight", ModelAssetType);

const renderer = actor.addComponentAndGet(ModelRenderer, {
  asset: knight,
  animations: { default: "idle" }
});

renderer.animation.play("walk");
```

The scene must [declare the asset](../assets.md#using-an-asset).

## Options

```ts
interface ModelRendererOptions {
  asset?: AssetReference<Model>;
  model?: Model; // a loaded model, instead of asset
  castShadow?: boolean | null; // null, as in the model
  receiveShadow?: boolean | null; // null, as in the model
  animations?: {
    default?: string; // clip played on start
    fadeDuration?: number; // 1, seconds
    clipNameRewriter?: (name: string) => string;
  };
  shader?: Shader | null; // null, replaces every material
  uniforms?: ShaderUniformValues; // {}
}
```

## Methods

### configure(options): this

Changes `castShadow` and `receiveShadow`. `null` gives each mesh back the flag
it has in the model.

### assignUniforms(values): this

Changes uniforms of the shader while it runs. Does nothing without a shader.

## Animation

```ts
interface ModelAnimation {
  fadeDuration: number;
  onFinished: ((clipName: string) => void) | null; // end of a clip that does not loop
  readonly currentName: string | null;
  readonly isPlaying: boolean;
  readonly isPaused: boolean;
}
```

### play(name, options?): void

Crossfades to a clip. Throws when the model has no clip of that name.

```ts
renderer.animation.play("attack", {
  loop: false, // true
  fadeInDuration: 0.1, // fadeDuration
  fadeOutDuration: 0.1 // fadeInDuration
});
```

### stop(options?): void

Stops the clip at once, or over `fadeOutDuration` seconds.

### pause(): void

### resume(): void
