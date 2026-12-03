// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  cameraFar,
  clamp,
  mrt,
  output,
  positionView,
  vec4
} from "three/tsl";

// Import Internal Dependencies
import { drawBlendedPhase } from "../shading/blendedPhase.ts";
import {
  drawOverridden,
  interceptDrawsInto,
  type BlendState,
  type RenderObjectFunction
} from "./objectDrawing.ts";

// CONSTANTS
const kDepthWeightRange = 10;
const kMaxOpacity = 0.9999;
const kAdditive: BlendState = {
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneFactor,
  blendEquation: THREE.AddEquation,
  blendEquationAlpha: THREE.AddEquation,
  depthWrite: false,
  forceSinglePass: true
};

export class TranslucentTarget {
  readonly #target: THREE.RenderTarget;
  readonly #output: THREE.MRTNode;

  constructor(
    base: THREE.RenderTarget
  ) {
    const target = new THREE.RenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      count: 2
    });
    const [accumulation, opticalDepth] = target.textures;
    accumulation.name = "accumulation";
    opticalDepth.name = "opticalDepth";
    target.depthTexture = base.depthTexture;
    this.#target = target;

    const materialBlending = new THREE.BlendMode(THREE.MaterialBlending);
    const transmittance = output.a.min(kMaxOpacity).oneMinus();
    this.#output = mrt({
      accumulation: weightedColor(),
      opticalDepth: vec4(transmittance.log().negate(), 0, 0, 0)
    })
      .setBlendMode("accumulation", materialBlending)
      .setBlendMode("opticalDepth", materialBlending);
  }

  get accumulation(): THREE.Texture {
    return this.#target.textures[0];
  }

  get opticalDepth(): THREE.Texture {
    return this.#target.textures[1];
  }

  fitTo(
    base: THREE.RenderTarget
  ): void {
    this.#target.samples = base.samples;
    this.#target.setSize(base.width, base.height);
  }

  init(
    renderer: THREE.Renderer
  ): void {
    renderer.initRenderTarget(this.#target);
  }

  clear(
    renderer: THREE.Renderer
  ): void {
    renderer.setRenderTarget(this.#target);
    renderer.setMRT(this.#output);
    renderer.setClearColor(0, 0);
    renderer.clear(true, false, false);
  }

  draw(
    renderer: THREE.Renderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    renderObject: RenderObjectFunction | null
  ): void {
    this.clear(renderer);
    renderer.autoClear = false;
    renderer.opaque = false;
    renderer.transparent = true;
    scene.background = null;
    scene.backgroundNode = null;
    renderer.setRenderObjectFunction(interceptDrawsInto(
      renderer,
      this.#target,
      renderObject,
      (material, draw) => drawOverridden(material, kAdditive, draw)
    ));
    drawBlendedPhase(
      "translucent",
      () => renderer.render(scene, camera)
    );
  }

  dispose(): void {
    this.#target.depthTexture = null;
    this.#target.dispose();
  }
}

function weightedColor(): THREE.Node {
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

  return vec4(output.rgb.mul(output.a), output.a).mul(weight);
}
