# StudioSky

A neutral gradient background for an editor viewport. Requires `THREE.WebGPURenderer`.

```ts
import { StudioSky } from "@jolly-pixel/three";

const sky = new StudioSky("dark");
scene.background = null;
scene.backgroundNode = sky.node;
```

The constructor takes `"dark"` or `"light"`. Assign `backdrop` to switch later; `node` stays the same:

```ts
sky.backdrop = "light";
```
