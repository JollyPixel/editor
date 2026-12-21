# StudioSky

A neutral gradient background for an editor viewport. Requires `THREE.WebGPURenderer`.

```ts
import { StudioSky } from "@jolly-pixel/three";

scene.background = null;
scene.backgroundNode = new StudioSky("dark").node;
```

The constructor takes `"dark"` or `"light"`. The theme is fixed: create one instance per theme and keep their nodes to avoid recompiling the shader on each switch.
