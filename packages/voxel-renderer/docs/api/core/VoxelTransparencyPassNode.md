# VoxelTransparencyPassNode

A `THREE.PassNode` that renders a scene with weighted blended (order
independent) transparency, so overlapping water, glass and leaves composite
without sorting. Use it in place of `pass()` as the scene input of a
`THREE.RenderPipeline`. `VoxelView` does not install it.

Texels of blended blocks with full alpha are drawn with the opaque surfaces:
they write depth and hide what lies behind them, so a window frame stays solid
while its glass blends. Only texels below full alpha are blended.

```ts
import * as THREE from "three/webgpu";
import { voxelTransparencyPass } from "@jolly-pixel/voxel.renderer";

const renderer = new THREE.WebGPURenderer();
await renderer.init();
const pipeline = new THREE.RenderPipeline(renderer, voxelTransparencyPass(scene, camera));

renderer.setAnimationLoop(() => pipeline.render());
```

With `@jolly-pixel/backend.three`, return it from a camera's `postProcessing`:

```ts
camera.postProcessing = ({ scene, camera }) => voxelTransparencyPass(scene, camera);
```

## API

```ts
function voxelTransparencyPass(
  scene: THREE.Scene,
  camera: THREE.Camera,
  options?: VoxelTransparencyPassOptions
): VoxelTransparencyPassNode;

class VoxelTransparencyPassNode extends THREE.PassNode {
  constructor(scene: THREE.Scene, camera: THREE.Camera, options?: VoxelTransparencyPassOptions);
}
```

| Option | Default | Description |
| --- | --- | --- |
| `samples` | `renderer.samples` | MSAA samples of the offscreen targets; `0` disables antialiasing. |

Works with `WebGPURenderer`, including `forceWebGL: true`, not with the classic
`WebGLRenderer`. `dispose()` releases the render targets; the caller owns the
scene, camera and renderer.

## Chaining nodes

The node's value is the final colour, so further nodes can use it. The
`PassNode` texture API covers the opaque draw only:

- `getTextureNode("output")` is the opaque image, with the full-alpha texels
  of blended blocks, before translucent texels.
- `getTextureNode("depth")` and `getLinearDepthNode()` hold the depth of that
  image; translucent texels write no depth.
- `setMRT()` adds attachments, such as normals, to the opaque draw.

Pass `{ samples: 0 }` when a later node samples the depth or MRT textures.

Nodes that take a texture, such as `traa()`, turn a pass node into its
`getTextureNode()`, the opaque image without translucent texels. Wrap the pass
in `rtt()` to hand them the final colour:

```ts
import { traa } from "three/addons/tsl/display/TRAANode.js";
import { mrt, output, rtt, velocity } from "three/tsl";

camera.postProcessing = ({ scene, camera }) => {
  const scenePass = voxelTransparencyPass(scene, camera, { samples: 0 });
  scenePass.setMRT(mrt({ output, velocity }));

  return traa(
    rtt(scenePass),
    scenePass.getTextureNode("depth"),
    scenePass.getTextureNode("velocity"),
    camera
  );
};
```

```ts
import { ao } from "three/addons/tsl/display/GTAONode.js";
import { mrt, normalView, output, vec3, vec4 } from "three/tsl";

camera.postProcessing = ({ scene, camera }) => {
  const scenePass = voxelTransparencyPass(scene, camera, { samples: 0 });
  scenePass.setMRT(mrt({ output, normal: normalView }));
  const occlusion = ao(
    scenePass.getTextureNode("depth"),
    scenePass.getTextureNode("normal"),
    camera
  ).getTextureNode();

  return scenePass.mul(vec4(vec3(occlusion.r), 1));
};
```

### Selective bloom

Glowing blocks write their glow to the `emissive` material output, and blocks
lit by [block light](./VoxelView.md#block-light) do
not, so bloom fed from it halos the light sources only.

```ts
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { emissive, mrt, output } from "three/tsl";

camera.postProcessing = ({ scene, camera }) => {
  const scenePass = voxelTransparencyPass(scene, camera);
  scenePass.setMRT(mrt({ output, emissive }));

  return scenePass.add(bloom(scenePass.getTextureNode("emissive"), 0.6, 0.2));
};
```

The MRT covers the opaque draw only: translucent texels of glowing blocks do
not bloom.

## Limitations

- Colour is a depth-weighted average, not exact back-to-front compositing, and
  can shift as the camera moves.
- Double-sided transparent blocks contribute both their near and far walls.
- Every transparent material in the scene goes through the pass, voxel or not,
  and its own blend settings are ignored, so additive effects need a separate
  render pass. When no transparent object is in view, the transparent draw is
  skipped.
