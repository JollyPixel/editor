// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import type { PostProcessing } from "./PostProcessing.ts";

type FogKind = "none" | "linear" | "exp2";

export class SceneLayout {
  readonly #parts: readonly unknown[];

  constructor(
    scene: THREE.Scene,
    postProcessing: PostProcessing | null
  ) {
    this.#parts = [
      fogKind(scene.fog),
      scene.environment,
      scene.environmentNode,
      scene.background instanceof THREE.Color ? THREE.Color : scene.background,
      scene.backgroundNode,
      postProcessing
    ];
  }

  equals(
    other: SceneLayout
  ): boolean {
    return this.#parts.every((part, index) => part === other.#parts[index]);
  }
}

function fogKind(
  fog: THREE.Fog | THREE.FogExp2 | null
): FogKind {
  if (fog === null) {
    return "none";
  }

  return fog instanceof THREE.FogExp2 ? "exp2" : "linear";
}
