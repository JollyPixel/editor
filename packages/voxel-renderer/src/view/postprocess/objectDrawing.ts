// Import Third-party Dependencies
import type * as THREE from "three/webgpu";

export type RenderObjectFunction = Parameters<
  THREE.Renderer["setRenderObjectFunction"]
>[0] & {};

export type BlendState = Pick<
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

export type TargetedDraw = (
  material: THREE.Material,
  draw: () => void
) => void;

interface TransmittingMaterial {
  transparent: boolean;
  transmission?: number;
  transmissionNode?: { isNode?: boolean; } | null;
  backdropNode?: { isNode?: boolean; } | null;
}

export function isTransparent(
  material: TransmittingMaterial
): boolean {
  return material.transparent === true ||
    (material.transmission ?? 0) > 0 ||
    material.transmissionNode?.isNode === true ||
    material.backdropNode?.isNode === true;
}

export function interceptDrawsInto(
  renderer: THREE.Renderer,
  target: THREE.RenderTarget,
  renderObject: RenderObjectFunction | null,
  intercept: TargetedDraw
): RenderObjectFunction {
  return (...args) => {
    function draw(): void {
      if (renderObject) {
        renderObject(...args);
      }
      else {
        renderer.renderObject(...args);
      }
    }
    if (renderer.getRenderTarget() === target) {
      intercept(args[4], draw);
    }
    else {
      draw();
    }
  };
}

export function drawOverridden(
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
