// Import Third-party Dependencies
import type { Node } from "three/webgpu";
import {
  float,
  select,
  uniform
} from "three/tsl";

// CONSTANTS
const kOpaqueAlpha = 254.5 / 255;
const kPhases = {
  all: 0,
  opaque: 1,
  translucent: 2
} as const;

export type BlendedPhase = Exclude<keyof typeof kPhases, "all">;
export type PhaseAlpha = (alpha: Node<"float">) => Node<"float">;

const phase = uniform(kPhases.all);
const splitMaterials = new WeakSet<object>();

export function splitBlendedAlpha(
  material: object
): PhaseAlpha {
  splitMaterials.add(material);

  return phaseAlpha;
}

export function isSplitBlended(
  material: object
): boolean {
  return splitMaterials.has(material);
}

export function drawBlendedPhase(
  value: BlendedPhase,
  draw: () => void
): void {
  phase.value = kPhases[value];
  try {
    draw();
  }
  finally {
    phase.value = kPhases.all;
  }
}

function phaseAlpha(
  alpha: Node<"float">
): Node<"float"> {
  const opaque = alpha.greaterThanEqual(kOpaqueAlpha);
  const drawsOpaque = phase.equal(kPhases.opaque);
  drawsOpaque.and(opaque.not()).discard();
  phase.equal(kPhases.translucent).and(opaque).discard();

  return select(drawsOpaque, float(1), alpha);
}
