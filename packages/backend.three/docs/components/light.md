# LightComponent

Adds a light to an actor. Directional and spot lights shine along the actor's
forward axis (`-Z`), so rotate the actor to aim them.

```ts
import { LightComponent } from "@jolly-pixel/backend.three";

const sun = world.createActor("sun")
  .addComponent(LightComponent, {
    intensity: 2,
    castShadow: true
  });
sun.transform.lookAt({ x: -1, y: -2, z: -1 });
```

## Options

```ts
interface LightOptions {
  kind?: "ambient" | "hemisphere" | "directional" | "point" | "spot"; // "directional"
  color?: THREE.ColorRepresentation; // "#ffffff"
  groundColor?: THREE.ColorRepresentation; // "#444444", hemisphere
  intensity?: number; // 1
  distance?: number; // 0 (no limit), point and spot
  decay?: number; // 2, point and spot
  angle?: number; // 60 degrees, in [0, 90], spot
  penumbra?: number; // 0, in [0, 1], spot
  castShadow?: boolean; // false, not for ambient and hemisphere
  shadowMapSize?: number; // 1024 texels
  shadowBias?: number; // 0
}
```

Shadows also need the renderer's
[`shadows` option](../rendering/renderer.md#options), and meshes that cast and
receive them.

## Properties

```ts
interface LightComponent {
  readonly threeLight: THREE.Light;
  readonly kind: LightKind;
}
```

## Methods

### configure(options): this

Changes the options it is given. A new `kind` replaces `threeLight`.
