// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { lights } from "three/tsl";

export interface BuiltShader {
  readonly vertex: string;
  readonly fragment: string;
}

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
  createNodeBuilder(
    object: THREE.Object3D,
    renderer: THREE.WebGPURenderer
  ): ShaderBuilder;
}

export function buildShader(
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>
): BuiltShader {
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
  builder.material = mesh.material;
  builder.context.material = mesh.material;
  builder.lightsNode = lights([new THREE.DirectionalLight()]);
  builder.build();

  return {
    vertex: builder.vertexShader,
    fragment: builder.fragmentShader
  };
}
