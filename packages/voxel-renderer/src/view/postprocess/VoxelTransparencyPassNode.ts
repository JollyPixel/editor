// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  passTexture,
  vec4
} from "three/tsl";

// Import Internal Dependencies
import { SettledSize } from "./SettledSize.ts";
import { TranslucentTarget } from "./TranslucentTarget.ts";
import {
  drawOverridden,
  interceptDrawsInto,
  isTransparent,
  type BlendState,
  type TargetedDraw
} from "./objectDrawing.ts";
import {
  drawBlendedPhase,
  isSplitBlended
} from "../shading/blendedPhase.ts";

// CONSTANTS
const kOpaqueTexels: Partial<BlendState> = {
  blending: THREE.NoBlending,
  depthWrite: true,
  forceSinglePass: true
};

export interface VoxelTransparencyPassOptions {
  /**
   * MSAA sample count of the offscreen targets; 0 disables antialiasing.
   * @default renderer.samples
   */
  samples?: number;
}

export class VoxelTransparencyPassNode extends THREE.PassNode {
  #scene: THREE.Scene;
  #translucent: TranslucentTarget;
  #composite: THREE.Node;
  #renderer: THREE.Renderer | null = null;
  #allocated = new SettledSize();
  #primed = false;
  #cleared = false;
  #drewTransparent = false;

  constructor(
    scene: THREE.Scene,
    camera: THREE.Camera,
    options: VoxelTransparencyPassOptions = {}
  ) {
    super(THREE.PassNode.COLOR, scene, camera, options);
    this.#scene = scene;
    this.#translucent = new TranslucentTarget(this.renderTarget);
    this.#composite = this.#compose();
  }

  override setup(
    builder: THREE.NodeBuilder
  ): THREE.Node {
    super.setup(builder);
    this.#renderer = builder.renderer;
    this.#translucent.fitTo(this.renderTarget);

    return this.#composite;
  }

  override setSize(
    width: number,
    height: number
  ): void {
    if (this.#allocated.request(width, height)) {
      this.#primed = false;
      this.#cleared = false;
    }
    super.setSize(this.#allocated.width, this.#allocated.height);

    this.#translucent.fitTo(this.renderTarget);
    if (!this.#primed && this.#renderer) {
      this.#renderer.initRenderTarget(this.renderTarget);
      this.#translucent.init(this.#renderer);
      this.#primed = true;
    }
  }

  override updateBefore(
    frame: THREE.NodeFrame
  ): undefined {
    const renderer = frame.renderer;
    if (!renderer) {
      return;
    }

    const scene = this.#scene;
    const rendererState = THREE.RendererUtils.saveRendererState(renderer);
    const sceneState = THREE.RendererUtils.saveSceneState(scene);
    const renderObject = renderer.getRenderObjectFunction();
    try {
      this.#drewTransparent = false;
      renderer.setRenderObjectFunction(interceptDrawsInto(
        renderer,
        this.renderTarget,
        renderObject,
        this.#drawOpaqueTexels
      ));
      drawBlendedPhase("opaque", () => super.updateBefore(frame));

      const blended = this.#drewTransparent;
      if (!blended && this.#cleared) {
        return;
      }
      this.#cleared = !blended;

      if (blended) {
        this.#translucent.draw(
          renderer,
          scene,
          this.camera,
          renderObject
        );
      }
      else {
        this.#translucent.clear(renderer);
      }
    }
    finally {
      THREE.RendererUtils.restoreRendererState(renderer, rendererState);
      THREE.RendererUtils.restoreSceneState(scene, sceneState);
    }
  }

  override dispose(): void {
    this.#translucent.dispose();
    super.dispose();
  }

  #compose(): THREE.Node {
    const base = this.getTextureNode("output");
    const accumulated = passTexture(this, this.#translucent.accumulation);
    const covered = passTexture(this, this.#translucent.opticalDepth).r
      .negate()
      .exp()
      .oneMinus();
    const remaining = covered.oneMinus();
    const alpha = covered.add(base.a.mul(remaining));
    const rgb = accumulated.rgb.div(accumulated.a.max(0.000001))
      .mul(covered).add(base.rgb.mul(remaining));

    return vec4(rgb, alpha);
  }

  #drawOpaqueTexels: TargetedDraw = (material, draw) => {
    if (!isTransparent(material)) {
      draw();

      return;
    }
    this.#drewTransparent = true;
    if (isSplitBlended(material)) {
      drawOverridden(material, kOpaqueTexels, draw);
    }
  };
}

export function voxelTransparencyPass(
  scene: THREE.Scene,
  camera: THREE.Camera,
  options: VoxelTransparencyPassOptions = {}
): VoxelTransparencyPassNode {
  return new VoxelTransparencyPassNode(scene, camera, options);
}
