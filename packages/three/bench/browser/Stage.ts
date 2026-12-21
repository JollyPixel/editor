// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// CONSTANTS
const kWidth = 1280;
const kHeight = 720;
const kOrbitRadius = 14;
const kOrbitHeight = 8;
const kOrbitStep = 0.01;
const kStartAngle = 0.7;

export interface BenchBackend {
  isWebGPUBackend?: boolean;
  trackTimestamp: boolean;
  device: {
    queue: {
      onSubmittedWorkDone(): Promise<void>;
    };
  };
  timestampQueryPool: {
    render: {
      timestamps: Map<string, number>;
    };
  };
}

export interface BenchRenderer {
  renderer: THREE.WebGPURenderer;
  backend: BenchBackend;
}

export async function createRenderer(): Promise<BenchRenderer> {
  const renderer = new THREE.WebGPURenderer({
    antialias: true,
    trackTimestamp: true
  });
  await renderer.init();
  const backend = renderer.backend as unknown as BenchBackend;
  if (backend.isWebGPUBackend !== true) {
    throw new Error("The three benchmark needs a WebGPU adapter.");
  }
  renderer.setSize(kWidth, kHeight);
  document.body.append(renderer.domElement);

  return { renderer, backend };
}

export class Stage {
  readonly renderer: THREE.WebGPURenderer;
  readonly backend: BenchBackend;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(50, kWidth / kHeight, 0.1, 500);
  readonly target: THREE.Mesh;

  #angle = kStartAngle;

  constructor(
    { renderer, backend }: BenchRenderer
  ) {
    this.renderer = renderer;
    this.backend = backend;
    this.scene.background = new THREE.Color("#1a1a2e");
    this.target = this.addMesh(new THREE.BoxGeometry(2, 2, 2));
    this.resetCamera();
  }

  get canvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  addMesh(
    geometry: THREE.BufferGeometry
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({ color: "#a7b0bf" })
    );
    this.scene.add(mesh);

    return mesh;
  }

  beginFrame(): void {
    const info = this.renderer.info as { frame: number; };
    info.frame++;
  }

  resetCamera(): void {
    this.#angle = kStartAngle;
    this.#placeCamera();
  }

  orbit(): void {
    this.#angle += kOrbitStep;
    this.#placeCamera();
  }

  #placeCamera(): void {
    this.camera.position.set(
      Math.cos(this.#angle) * kOrbitRadius,
      kOrbitHeight,
      Math.sin(this.#angle) * kOrbitRadius
    );
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld();
  }
}
