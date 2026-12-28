# MeshRenderer

Draws a primitive shape.

```ts
import { MeshRenderer } from "@jolly-pixel/backend.three";

const ball = actor.addComponentAndGet(MeshRenderer, {
  geometry: {
    kind: "sphere",
    radius: 0.5,
    widthSegments: 32,
    heightSegments: 16
  },
  material: { color: "#ff8800", roughness: 0.4 },
  castShadow: true
});

ball.configure({ material: { color: "#00aaff" } });
```

## Options

```ts
interface MeshRendererOptions {
  geometry?: MeshGeometry; // a 1x1x1 box
  material?: {
    color?: THREE.ColorRepresentation; // "#ffffff"
    roughness?: number; // 1
    metalness?: number; // 0
    emissive?: THREE.ColorRepresentation; // "#000000"
    emissiveIntensity?: number; // 1
    opacity?: number; // 1
    flatShading?: boolean; // false
  };
  castShadow?: boolean; // false
  receiveShadow?: boolean; // false
  shader?: Shader | null; // null, replaces the material
  uniforms?: ShaderUniformValues; // {}
  fields?: Systems.ScalarFieldReader; // none
}
```

`MeshGeometry` has a `kind`: `box`, `sphere`, `plane`, `cylinder`, `cone`,
`torus` or `capsule`. Its other fields are the parameters of the matching
three.js geometry, all required. Start from `MESH_GEOMETRY_DEFAULTS` to set
only some:

```ts
import { MESH_GEOMETRY_DEFAULTS } from "@jolly-pixel/backend.three";

ball.configure({
  geometry: { ...MESH_GEOMETRY_DEFAULTS.sphere, radius: 2 }
});
```

## Properties

```ts
interface MeshRenderer {
  readonly threeMesh: THREE.Mesh;
  readonly geometry: MeshGeometry;
  readonly shader: Shader | null;
}
```

Meshes with the same settings share one material, so change it with
`configure()` rather than through `threeMesh.material`.

## Methods

### configure(options): this

Changes the geometry, material or shadow options it is given.

### assignUniforms(values): this

Changes uniforms of the shader while it runs. Does nothing without a shader.

## Sampling another component

A shader can read a field of another component in world space, such as the
shore of a voxel map for a water plane. Declare a texture and two `Vector4`
uniforms with the same name, suffixed `U` and `V`:

```ts
import { positionWorld, vec2, vec4 } from "three/tsl";
import { DataTexture, MeshBasicNodeMaterial, RedFormat, Vector4 } from "three/webgpu";

const empty = new DataTexture(new Uint8Array(1), 1, 1, RedFormat);
empty.needsUpdate = true;

export const uniforms = {
  banks: empty,
  banksU: new Vector4(),
  banksV: new Vector4()
};

export default function material({ banks, banksU, banksV }) {
  const mesh = new MeshBasicNodeMaterial();
  const world = vec4(positionWorld, 1);
  const uv = vec2(world.dot(banksU), world.dot(banksV));
  mesh.colorNode = banks.sample(uv.clamp(0, 1)).rrr;

  return mesh;
}
```

Pick the source in the scene inspector, or pass it as `fields`:

```ts
actor.addComponent(MeshRenderer, {
  shader,
  fields: {
    field: (name) => (name === "banks" ? { source: voxelRenderer, output: "slice" } : null)
  }
});
```

The field is read at the height of the mesh, so keep the surface horizontal.
