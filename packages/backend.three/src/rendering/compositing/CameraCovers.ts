// Import Internal Dependencies
import type { ThreeRenderComponent } from "../ThreeRenderComponent.ts";
import type { CameraPass } from "./CameraPass.ts";

export interface CoveredCamera {
  camera: ThreeRenderComponent;
  by: ThreeRenderComponent;
}

export class CameraCovers {
  #seen = new WeakSet<ThreeRenderComponent>();
  #onCovered: (covered: CoveredCamera) => void;

  constructor(
    onCovered: (covered: CoveredCamera) => void
  ) {
    this.#onCovered = onCovered;
  }

  find(
    passes: readonly CameraPass[]
  ): Map<CameraPass, CameraPass> {
    const covers = new Map<CameraPass, CameraPass>();
    const erasing: CameraPass[] = [];

    for (const pass of passes.toReversed()) {
      const cover = erasing.find((later) => later.region.contains(pass.region));
      if (cover) {
        covers.set(pass, cover);
      }
      else if (pass.erases) {
        erasing.push(pass);
      }
    }

    return covers;
  }

  report(
    passes: readonly CameraPass[],
    covers: ReadonlyMap<CameraPass, CameraPass>
  ): void {
    for (const pass of passes) {
      const { component } = pass;
      const cover = covers.get(pass);
      if (cover && !this.#seen.has(component)) {
        this.#onCovered({
          camera: component,
          by: cover.component
        });
      }
      this.#seen.add(component);
    }
  }
}
