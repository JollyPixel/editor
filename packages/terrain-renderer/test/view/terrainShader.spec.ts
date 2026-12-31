// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { lights } from "three/tsl";

// Import Internal Dependencies
import { TerrainView } from "#src/index.ts";
import { stripTerrain } from "../helpers/terrain.ts";

// CONSTANTS
const kMaxShaderLength = 200_000;

interface ShaderBuilder {
  scene: THREE.Scene;
  camera: THREE.Camera;
  material: THREE.Material;
  lightsNode: THREE.Node;
  context: { material: THREE.Material; };
  vertexShader: string;
  fragmentShader: string;

  build(): void;
}

interface ShaderBackend {
  createNodeBuilder(object: THREE.Object3D, renderer: THREE.WebGPURenderer): ShaderBuilder;
}

function buildShader(
  mesh: THREE.Object3D,
  material: THREE.Material
): ShaderBuilder {
  const canvas = {
    width: 1,
    height: 1,
    style: {},
    addEventListener: () => undefined,
    removeEventListener: () => undefined
  } as unknown as HTMLCanvasElement;
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  Reflect.set(renderer, "_bindings", undefined);

  const backend = renderer.backend as unknown as ShaderBackend;
  const builder = backend.createNodeBuilder(mesh, renderer);
  builder.scene = new THREE.Scene();
  builder.camera = new THREE.PerspectiveCamera();
  builder.material = material;
  builder.context.material = material;
  builder.lightsNode = lights([new THREE.DirectionalLight()]);
  builder.build();

  return builder;
}

describe("terrain shader", () => {
  test("the vertex shader looks a height up from one place, so that it compiles in seconds", () => {
    const view = new TerrainView(stripTerrain(1));
    const { vertexShader, fragmentShader } = buildShader(view.root.children[0], view.material);
    view.dispose();

    assert.equal(vertexShader.match(/(?<!fn )\bterrainHeightAt\s*\(/g)?.length, 1);
    for (const shader of [vertexShader, fragmentShader]) {
      assert.ok(shader.length < kMaxShaderLength, `${shader.length} characters`);
    }
  });
});
