# SpriteRenderer

Draws a 2D sprite from a spritesheet, always facing the camera.

```ts
import { AssetReference } from "@jolly-pixel/asset";
import { SpriteRenderer, TEXTURE_ASSET } from "@jolly-pixel/backend.three";

const heroSheet = new AssetReference("hero", TEXTURE_ASSET);

const sprite = actor.addComponentAndGet(SpriteRenderer, {
  texture: heroSheet,
  tileHorizontal: 8,
  tileVertical: 4,
  animations: {
    walk: { from: 0, to: 7 },
    jump: [8, 9, 10, 11]
  }
});

sprite.animation.play("walk", { duration: 0.6, loop: true });
```

The scene must [declare the texture](../assets.md#using-an-asset).

## Options

```ts
interface SpriteRendererOptions {
  texture: AssetReference<THREE.Texture>;
  tileHorizontal: number; // columns of the sheet
  tileVertical: number; // rows of the sheet
  animations?: Record<string, number[] | { from: number; to: number; }>;
  flip?: { horizontal?: boolean; vertical?: boolean; }; // false
}
```

Frames count from 0, left to right from the top row.

## Properties

```ts
interface SpriteRenderer {
  frameIndex: number;
  flip: { horizontal: boolean; vertical: boolean; };
  opacity: number;
}
```

## Animation

### play(name, options): void

`duration` is the length of one cycle in seconds, and `loop` is `false` by
default. An unknown name logs a warning.

### pause(): void

### resume(): void

### stop(): void

`animation.isPlaying` tells whether one is running.
