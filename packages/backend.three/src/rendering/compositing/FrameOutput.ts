// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  positionGeometry,
  renderOutput,
  texture,
  vec4
} from "three/tsl";

export interface FrameOutputRenderer {
  render(object: THREE.Object3D, camera: THREE.Camera): void;
  compileAsync(object: THREE.Object3D, camera: THREE.Camera): Promise<void>;
}

class OutputQuad {
  readonly toneMapping: THREE.ToneMapping;
  readonly colorSpace: string;
  readonly quad: THREE.QuadMesh;
  readonly #material = new THREE.NodeMaterial();

  constructor(
    frame: THREE.Node,
    toneMapping: THREE.ToneMapping,
    colorSpace: string
  ) {
    this.toneMapping = toneMapping;
    this.colorSpace = colorSpace;

    const material = this.#material;
    material.name = "FrameTarget";
    material.depthTest = false;
    material.depthWrite = false;
    material.vertexNode = vec4(positionGeometry.xy, 0, 1);
    material.fragmentNode = renderOutput(frame, toneMapping, colorSpace);
    this.quad = new THREE.QuadMesh(material);
    this.quad.name = "Output";
    this.quad.userData.frameOutput = true;
  }

  outputs(
    toneMapping: THREE.ToneMapping,
    colorSpace: string
  ): boolean {
    return this.toneMapping === toneMapping && this.colorSpace === colorSpace;
  }

  dispose(): void {
    this.#material.dispose();
  }
}

export class FrameOutput {
  #renderer: FrameOutputRenderer;
  #frame: THREE.TextureNode;
  #shown: OutputQuad | null = null;
  #next: OutputQuad | null = null;
  #onReveal: () => void;

  constructor(
    renderer: FrameOutputRenderer,
    frame: THREE.Texture,
    onReveal: () => void
  ) {
    this.#renderer = renderer;
    this.#frame = texture(frame);
    this.#onReveal = onReveal;
  }

  retarget(
    frame: THREE.Texture
  ): void {
    this.#frame.value = frame;
  }

  draw(
    toneMapping: THREE.ToneMapping,
    colorSpace: string
  ): void {
    const shown = this.#shown ?? new OutputQuad(this.#frame, toneMapping, colorSpace);
    this.#shown = shown;
    if (shown.outputs(toneMapping, colorSpace)) {
      this.#dropNext();
    }
    else if (!this.#next?.outputs(toneMapping, colorSpace)) {
      this.#prepare(toneMapping, colorSpace);
    }

    const { quad } = shown;
    this.#renderer.render(quad, quad.camera);
  }

  dispose(): void {
    this.#dropNext();
    this.#shown?.dispose();
    this.#shown = null;
  }

  #prepare(
    toneMapping: THREE.ToneMapping,
    colorSpace: string
  ): void {
    this.#dropNext();
    const next = new OutputQuad(this.#frame, toneMapping, colorSpace);
    this.#next = next;

    const reveal = (): void => {
      if (this.#next !== next) {
        return;
      }
      this.#shown?.dispose();
      this.#shown = next;
      this.#next = null;
      this.#onReveal();
    };
    this.#renderer.compileAsync(next.quad, next.quad.camera).then(reveal, reveal);
  }

  #dropNext(): void {
    this.#next?.dispose();
    this.#next = null;
  }
}
