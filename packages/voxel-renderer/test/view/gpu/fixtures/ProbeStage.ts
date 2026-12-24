// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import type { VoxelView } from "../../../../src/view/VoxelView.ts";
import { PulledChunkMesh } from "../../../../src/view/meshing/pulling/PulledChunkMesh.ts";
import { chunkGroup } from "../../../helpers/view.ts";
import { renderFrames } from "./renderFrames.ts";

export interface ProbeStageOptions {
  forceWebGL: boolean;
  width: number;
  height: number;
  target?: THREE.RenderTargetOptions;
}

export class ProbeStage {
  readonly renderer: THREE.WebGPURenderer;
  readonly target: THREE.RenderTarget;
  readonly scene = new THREE.Scene();

  constructor(
    options: ProbeStageOptions
  ) {
    const { forceWebGL, width, height, target } = options;
    this.renderer = new THREE.WebGPURenderer({
      forceWebGL,
      antialias: false
    });
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.target = new THREE.RenderTarget(width, height, target);
    this.scene.background = new THREE.Color(0x000000);
  }

  static async open(
    options: ProbeStageOptions
  ): Promise<ProbeStage> {
    const stage = new ProbeStage(options);
    const { renderer } = stage;
    await renderer.init();
    if (!options.forceWebGL && !("isWebGPUBackend" in renderer.backend)) {
      renderer.dispose();
      throw new Error("The native WebGPU probe fell back to WebGL.");
    }
    renderer.setRenderTarget(stage.target);

    return stage;
  }

  async renderPixels(
    camera: THREE.Camera
  ): Promise<number[]> {
    await renderFrames(this.renderer, 2, () => this.renderer.render(this.scene, camera));
    const { width, height } = this.target;

    return Array.from(
      await this.renderer.readRenderTargetPixelsAsync(this.target, 0, 0, width, height)
    );
  }

  dispose(): void {
    this.target.dispose();
    this.renderer.dispose();
  }
}

export async function drawTexture(
  width: number,
  height: number,
  draw: (context: CanvasRenderingContext2D) => void
): Promise<THREE.Texture<HTMLImageElement>> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context === null) {
    throw new Error("The fixture canvas has no 2D context.");
  }
  draw(context);
  const image = new Image();
  image.src = canvas.toDataURL();
  await image.decode();
  const texture = new THREE.Texture(image);
  texture.needsUpdate = true;

  return texture;
}

export function drawTiles(
  tileSize: number,
  colors: string[]
): Promise<THREE.Texture<HTMLImageElement>> {
  return drawTexture(colors.length * tileSize, tileSize, (context) => {
    for (const [index, color] of colors.entries()) {
      context.fillStyle = color;
      context.fillRect(index * tileSize, 0, tileSize, tileSize);
    }
  });
}

export function topCamera(
  columns: number,
  rows: number
): THREE.Camera {
  const camera = new THREE.OrthographicCamera(
    -columns / 2,
    columns / 2,
    rows / 2,
    -rows / 2,
    0.1,
    100
  );
  camera.up.set(0, 0, -1);
  camera.position.set(columns / 2, 10, rows / 2);
  camera.lookAt(columns / 2, 0, rows / 2);
  camera.updateMatrixWorld();

  return camera;
}

export function pulledChunks(
  view: VoxelView
): PulledChunkMesh[] {
  const { children } = chunkGroup(view);
  const pulled = children.filter((child) => child instanceof PulledChunkMesh);
  if (pulled.length === 0 || pulled.length < children.length) {
    throw new Error("The chunk meshes are not vertex pulled.");
  }

  return pulled;
}
