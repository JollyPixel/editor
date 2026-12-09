// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import type { Systems } from "@jolly-pixel/ecs";
import {
  ReadbackPixels,
  renderToTarget
} from "@jolly-pixel/three";

// Import Internal Dependencies
import {
  STUDIO_AMBIENT,
  STUDIO_SUN
} from "../../scene/environment/viewEnvironments.ts";

// CONSTANTS
const kCameraFov = 45;
const kCameraZ = 2.2;
const kFitFactor = 0.78;
const kEnvironmentIntensity = 0.6;
const kMinPixelRatio = 2;
const kMaxPixelRatio = 3;
const kSamples = 4;

const kPreviewFitRadius = Math.tan((kCameraFov * Math.PI) / 360) *
  kCameraZ * kFitFactor;
export interface PreviewAngle {
  readonly yaw: number;
  readonly pitch: number;
}

export const PREVIEW_REST_ANGLE: PreviewAngle = {
  yaw: Math.PI / 4,
  pitch: 0.4
};

export interface PreviewStageOptions {
  renderer: Systems.Renderer<THREE.WebGPURenderer>;
  environmentMap: () => THREE.Texture | null;
}

export class PreviewStage {
  readonly #renderer: Systems.Renderer<THREE.WebGPURenderer>;
  readonly #environmentMap: () => THREE.Texture | null;
  readonly #scene = new THREE.Scene();
  readonly #camera = new THREE.PerspectiveCamera(kCameraFov, 1, 0.1, 20);
  #compileTarget: THREE.RenderTarget | null = null;
  #compiled = new WeakMap<THREE.Mesh, string>();
  #compiling = false;

  constructor(
    options: PreviewStageOptions
  ) {
    this.#renderer = options.renderer;
    this.#environmentMap = options.environmentMap;
    const sun = new THREE.DirectionalLight(STUDIO_SUN.color, STUDIO_SUN.intensity);
    sun.position.set(10, 20, 10);
    const ambient = new THREE.HemisphereLight(
      STUDIO_AMBIENT.skyColor,
      STUDIO_AMBIENT.groundColor,
      STUDIO_AMBIENT.intensity
    );
    this.#scene.add(ambient, sun);
    this.#camera.position.set(0, 0, kCameraZ);
  }

  get pixelRatio(): number {
    return Math.min(
      Math.max(Math.ceil(window.devicePixelRatio), kMinPixelRatio),
      kMaxPixelRatio
    );
  }

  createTarget(): THREE.RenderTarget {
    const target = new THREE.RenderTarget(1, 1, {
      samples: kSamples
    });
    target.texture.colorSpace = THREE.SRGBColorSpace;

    return target;
  }

  prepare(
    meshes: Iterable<THREE.Mesh>
  ): boolean {
    const pending: THREE.Mesh[] = [];
    for (const mesh of meshes) {
      if (this.#compiled.get(mesh) !== materialStamp(mesh)) {
        pending.push(mesh);
      }
    }
    if (pending.length === 0) {
      return true;
    }
    if (!this.#compiling) {
      void this.#compile(pending);
    }

    return false;
  }

  async capture(
    target: THREE.RenderTarget,
    mesh: THREE.Mesh,
    angle: PreviewAngle
  ): Promise<ImageData> {
    this.#adoptEnvironment([mesh]);
    mesh.rotation.set(angle.pitch, angle.yaw, 0);
    this.#scene.add(mesh);
    const renderer = this.#renderer.source;
    try {
      renderToTarget(renderer, this.#scene, this.#camera, target);
    }
    finally {
      this.#scene.remove(mesh);
    }

    const pixels = await ReadbackPixels.fromRenderTarget(renderer, target);

    return pixels.toImageData();
  }

  dispose(): void {
    this.#compileTarget?.dispose();
    this.#compileTarget = null;
  }

  async #compile(
    meshes: THREE.Mesh[]
  ): Promise<void> {
    this.#compiling = true;
    this.#adoptEnvironment(meshes);
    const stamps = meshes.map(materialStamp);
    try {
      await this.#renderOffscreen(meshes);
    }
    catch (error: unknown) {
      console.warn("[voxel-map] Block previews failed to compile ahead; they compile on capture.", error);
    }
    finally {
      meshes.forEach((mesh, index) => this.#compiled.set(mesh, stamps[index]));
      this.#compiling = false;
    }
  }

  #renderOffscreen(
    meshes: THREE.Mesh[]
  ): Promise<void> {
    this.#compileTarget ??= this.createTarget();
    this.#scene.add(...meshes);
    try {
      renderToTarget(
        this.#renderer.source,
        this.#scene,
        this.#camera,
        this.#compileTarget
      );

      return this.#renderer.compiled();
    }
    finally {
      this.#scene.remove(...meshes);
    }
  }

  #adoptEnvironment(
    meshes: readonly THREE.Mesh[]
  ): void {
    if (this.#scene.environment !== null || !meshes.some(needsEnvironment)) {
      return;
    }

    const environment = this.#environmentMap();
    if (environment !== null) {
      this.#scene.environment = environment;
      this.#scene.environmentIntensity = kEnvironmentIntensity;
      this.#compiled = new WeakMap();
    }
  }
}

function meshMaterials(
  mesh: THREE.Mesh
): THREE.Material[] {
  return Array.isArray(mesh.material) ?
    mesh.material :
    [mesh.material];
}

function materialStamp(
  mesh: THREE.Mesh
): string {
  return meshMaterials(mesh)
    .map((material) => `${material.uuid}@${material.version}`)
    .join(",");
}

function needsEnvironment(
  mesh: THREE.Mesh
): boolean {
  return meshMaterials(mesh).some(
    (material) => material instanceof THREE.MeshStandardMaterial
  );
}

export function fitGeometry(
  geometry: THREE.BufferGeometry
): void {
  geometry.computeBoundingSphere();
  const sphere = geometry.boundingSphere;
  if (sphere === null || sphere.radius <= 0) {
    return;
  }

  const { center, radius } = sphere;
  const scale = kPreviewFitRadius / radius;
  geometry.translate(-center.x, -center.y, -center.z);
  geometry.scale(scale, scale, scale);
}
