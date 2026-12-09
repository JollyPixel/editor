// Import Third-party Dependencies
import type * as THREE from "three";
import type { ResolvedBlockDefinition } from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import type { BlockRenderSources } from "./BlockRenderSources.ts";
import type { TurntableSubject } from "../../preview/SquareTurntable.ts";
import { BlockPreviewMeshes } from "./BlockPreviewMeshes.ts";

export class BlockPreviewSubject implements TurntableSubject {
  readonly #meshes: BlockPreviewMeshes;
  #block: ResolvedBlockDefinition | null = null;

  constructor(
    sources: BlockRenderSources
  ) {
    this.#meshes = new BlockPreviewMeshes(sources);
  }

  get mesh(): THREE.Mesh | null {
    return this.#block === null ?
      null :
      this.#meshes.entry(this.#block).mesh;
  }

  set block(
    block: ResolvedBlockDefinition | null
  ) {
    this.#block = block;
    this.#meshes.sync(block === null ? [] : [block]);
  }

  refresh(): boolean {
    return this.#meshes.refresh();
  }

  dispose(): void {
    this.#meshes.dispose();
  }
}
