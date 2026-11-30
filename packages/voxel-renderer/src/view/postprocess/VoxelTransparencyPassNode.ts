// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  cameraFar,
  clamp,
  mrt,
  output,
  passTexture,
  positionView,
  vec4
} from "three/tsl";

// Import Internal Dependencies
import { SettledSize } from "./SettledSize.ts";
import { TransparentScan } from "./TransparentScan.ts";
import {
  drawBlendedPhase,
  isSplitBlended
} from "../shading/blendedPhase.ts";

// CONSTANTS
const kDepthWeightRange = 10;
const kTargetOptions = {
  type: THREE.HalfFloatType,
  minFilter: THREE.LinearFilter,
  magFilter: THREE.LinearFilter
};
const kOpaqueTexels: Partial<BlendState> = {
  blending: THREE.NoBlending,
  depthWrite: true,
  forceSinglePass: true
};

type RenderObjectFunction = Parameters<
  THREE.Renderer["setRenderObjectFunction"]
>[0] & {};
type BlendState = Pick<
  THREE.Material,
  | "blending"
  | "blendSrc"
  | "blendDst"
  | "blendSrcAlpha"
  | "blendDstAlpha"
  | "blendEquation"
  | "blendEquationAlpha"
  | "depthWrite"
  | "forceSinglePass"
>;

interface TranslucentLayer {
  readonly target: THREE.RenderTarget;
  readonly output: THREE.MRTNode;
  readonly blending: BlendState;
}

export interface VoxelTransparencyPassOptions {
  /**
   * MSAA sample count of the offscreen targets; 0 disables antialiasing.
   * @default renderer.samples
   */
  samples?: number;
}

export class VoxelTransparencyPassNode extends THREE.PassNode {
  #scene: THREE.Scene;
  #layers: readonly TranslucentLayer[];
  #composite: THREE.Node;
  #renderer: THREE.Renderer | null = null;
  #allocated = new SettledSize();
  #primed = false;
  #transparents = new TransparentScan();
  #cleared = false;

  constructor(
    scene: THREE.Scene,
    camera: THREE.Camera,
    options: VoxelTransparencyPassOptions = {}
  ) {
    super(THREE.PassNode.COLOR, scene, camera, options);
    this.transparent = false;
    this.#scene = scene;

    const accumulation = new THREE.RenderTarget(1, 1, kTargetOptions);
    const coverage = new THREE.RenderTarget(1, 1, kTargetOptions);
    for (const target of [accumulation, coverage]) {
      target.depthTexture = this.renderTarget.depthTexture;
      target.texture.name = "output";
    }

    const depth = positionView.z.abs()
      .div(cameraFar)
      .mul(kDepthWeightRange)
      .add(1);
    const weight = clamp(
      output.a.add(0.01).pow(3).mul(32)
        .div(depth.pow(2)),
      0.01,
      32
    );
    this.#layers = [
      {
        target: accumulation,
        output: mrt({
          output: vec4(output.rgb.mul(output.a), output.a).mul(weight)
        }),
        blending: translucentBlending(THREE.OneFactor)
      },
      {
        target: coverage,
        output: mrt({ output: vec4(0, 0, 0, output.a) }),
        blending: translucentBlending(THREE.OneMinusSrcAlphaFactor)
      }
    ];

    const base = this.getTextureNode("output");
    const accumulated = passTexture(this, accumulation.texture);
    const covered = passTexture(this, coverage.texture).a.clamp(0, 1);
    const remaining = covered.oneMinus();
    const alpha = covered.add(base.a.mul(remaining));
    const rgb = accumulated.rgb.div(accumulated.a.max(0.000001))
      .mul(covered).add(base.rgb.mul(remaining));
    this.#composite = vec4(rgb, alpha);
  }

  override setup(
    builder: THREE.NodeBuilder
  ): THREE.Node {
    super.setup(builder);
    this.#renderer = builder.renderer;
    for (const { target } of this.#layers) {
      target.samples = this.renderTarget.samples;
    }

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

    const { width: targetWidth, height: targetHeight } = this.renderTarget;
    for (const { target } of this.#layers) {
      target.setSize(targetWidth, targetHeight);
    }
    if (!this.#primed && this.#renderer) {
      this.#renderer.initRenderTarget(this.renderTarget);
      for (const { target } of this.#layers) {
        this.#renderer.initRenderTarget(target);
      }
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
    const state = {
      target: renderer.getRenderTarget(),
      mrt: renderer.getMRT(),
      autoClear: renderer.autoClear,
      opaque: renderer.opaque,
      transparent: renderer.transparent,
      background: scene.background,
      backgroundNode: scene.backgroundNode,
      clearColor: renderer.getClearColor(new THREE.Color()),
      clearAlpha: renderer.getClearAlpha(),
      renderObject: renderer.getRenderObjectFunction()
    };
    try {
      super.updateBefore(frame);

      const transparency = this.#transparents.scan(scene);
      if (transparency === "none" && this.#cleared) {
        return;
      }
      this.#cleared = transparency === "none";

      renderer.autoClear = false;
      renderer.opaque = false;
      renderer.transparent = true;
      renderer.setClearColor(0, 0);
      scene.background = null;
      scene.backgroundNode = null;
      for (const layer of this.#layers) {
        renderer.setRenderTarget(layer.target);
        renderer.setMRT(layer.output);
        renderer.clear(true, false, false);
      }
      if (transparency === "none") {
        return;
      }

      if (transparency === "split") {
        this.#drawOpaqueTexels(renderer, state.renderObject);
      }
      for (const layer of this.#layers) {
        this.#drawTranslucent(renderer, layer, state.renderObject);
      }
    }
    finally {
      renderer.setRenderObjectFunction(state.renderObject);
      renderer.setMRT(state.mrt);
      renderer.setRenderTarget(state.target);
      renderer.setClearColor(state.clearColor, state.clearAlpha);
      renderer.autoClear = state.autoClear;
      renderer.opaque = state.opaque;
      renderer.transparent = state.transparent;
      scene.background = state.background;
      scene.backgroundNode = state.backgroundNode;
    }
  }

  override dispose(): void {
    for (const { target } of this.#layers) {
      target.depthTexture = null;
      target.dispose();
    }
    super.dispose();
  }

  #drawOpaqueTexels(
    renderer: THREE.Renderer,
    renderObject: RenderObjectFunction | null
  ): void {
    renderer.setRenderTarget(this.renderTarget);
    renderer.setMRT(this.getMRT());
    renderer.setRenderObjectFunction((...args) => {
      if (isSplitBlended(args[4])) {
        drawOverridden(
          args[4],
          kOpaqueTexels,
          () => drawObject(renderer, renderObject, args)
        );
      }
    });
    drawBlendedPhase(
      "opaque",
      () => renderer.render(this.#scene, this.camera)
    );
  }

  #drawTranslucent(
    renderer: THREE.Renderer,
    layer: TranslucentLayer,
    renderObject: RenderObjectFunction | null
  ): void {
    renderer.setRenderTarget(layer.target);
    renderer.setMRT(layer.output);
    renderer.setRenderObjectFunction((...args) => {
      drawOverridden(
        args[4],
        layer.blending,
        () => drawObject(renderer, renderObject, args)
      );
    });
    drawBlendedPhase(
      "translucent",
      () => renderer.render(this.#scene, this.camera)
    );
  }
}

function translucentBlending(
  blendDst: BlendState["blendDst"]
): BlendState {
  return {
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: blendDst,
    blendEquation: THREE.AddEquation,
    blendEquationAlpha: THREE.AddEquation,
    depthWrite: false,
    forceSinglePass: true
  };
}

function snapshotBlending(
  material: THREE.Material
): BlendState {
  return {
    blending: material.blending,
    blendSrc: material.blendSrc,
    blendDst: material.blendDst,
    blendSrcAlpha: material.blendSrcAlpha,
    blendDstAlpha: material.blendDstAlpha,
    blendEquation: material.blendEquation,
    blendEquationAlpha: material.blendEquationAlpha,
    depthWrite: material.depthWrite,
    forceSinglePass: material.forceSinglePass
  };
}

function drawObject(
  renderer: THREE.Renderer,
  renderObject: RenderObjectFunction | null,
  args: Parameters<RenderObjectFunction>
): void {
  if (renderObject) {
    renderObject(...args);
  }
  else {
    renderer.renderObject(...args);
  }
}

function drawOverridden(
  material: THREE.Material,
  overrides: Partial<BlendState>,
  draw: () => void
): void {
  const saved = snapshotBlending(material);
  Object.assign(material, overrides);
  try {
    draw();
  }
  finally {
    Object.assign(material, saved);
  }
}

export function voxelTransparencyPass(
  scene: THREE.Scene,
  camera: THREE.Camera,
  options: VoxelTransparencyPassOptions = {}
): VoxelTransparencyPassNode {
  return new VoxelTransparencyPassNode(scene, camera, options);
}
