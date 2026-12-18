// Import Third-party Dependencies
import { InvalidEntryError } from "@jolly-pixel/asset.common";

// Import Internal Dependencies
import type {
  VoxelModelCommand,
  VoxelModelSnapshot
} from "./types.ts";
import {
  ModelAnimationLinks,
  type ModelAnimationLinksReader
} from "./animation/ModelAnimationLinks.ts";
import {
  acceptsModelCommand,
  applyModelCommand,
  placeModelCommand
} from "./command/modelCommands.ts";
import type { ModelStores } from "./command/ModelCommandSpec.ts";
import {
  ModelMaterials,
  type ModelMaterialsReader
} from "./materials/ModelMaterials.ts";
import {
  ModelNodes,
  type ModelNodesReader
} from "./nodes/ModelNodes.ts";
import { ModelReference } from "./reference/ModelReference.ts";
import type { ReferenceImageJSON } from "./reference/ReferenceImage.ts";

export interface ModelTreeReader {
  readonly nodes: ModelNodesReader;
  readonly materials: ModelMaterialsReader;
  readonly animationSets: ModelAnimationLinksReader;
  readonly referenceImage: Readonly<ReferenceImageJSON> | null;
  toJSON(): VoxelModelSnapshot;
}

export class ModelTree implements ModelTreeReader {
  #stores: ModelStores = {
    nodes: new ModelNodes(),
    materials: new ModelMaterials(),
    animationSets: new ModelAnimationLinks(),
    reference: new ModelReference()
  };

  get nodes(): ModelNodesReader {
    return this.#stores.nodes;
  }

  get materials(): ModelMaterialsReader {
    return this.#stores.materials;
  }

  get animationSets(): ModelAnimationLinksReader {
    return this.#stores.animationSets;
  }

  get referenceImage(): Readonly<ReferenceImageJSON> | null {
    return this.#stores.reference.image;
  }

  accepts(
    command: VoxelModelCommand
  ): boolean {
    return acceptsModelCommand(this, command);
  }

  placeable(
    command: VoxelModelCommand
  ): VoxelModelCommand {
    return placeModelCommand(this, command);
  }

  apply(
    command: VoxelModelCommand
  ): void {
    applyModelCommand(this.#stores, command);
  }

  load(
    snapshot: VoxelModelSnapshot
  ): void {
    const stores: ModelStores = {
      nodes: new ModelNodes(),
      materials: new ModelMaterials(),
      animationSets: new ModelAnimationLinks(),
      reference: new ModelReference()
    };
    stores.reference.load(snapshot.referenceImage);
    stores.animationSets.load(snapshot.animationSets);
    stores.materials.load(snapshot.materials);
    stores.nodes.load(snapshot.nodes);
    for (const node of stores.nodes.scan()) {
      if (node.kind === "block" && !stores.materials.isAssignable(node.materialId)) {
        throw new InvalidEntryError("node", node.id, "has no such material");
      }
    }

    this.#stores = stores;
  }

  clear(): void {
    this.#stores.nodes.clear();
    this.#stores.materials.clear();
    this.#stores.animationSets.clear();
    this.#stores.reference.clear();
  }

  toJSON(): VoxelModelSnapshot {
    return {
      nodes: [...this.#stores.nodes.values()],
      materials: [...this.#stores.materials.values()],
      animationSets: this.#stores.animationSets.toJSON(),
      referenceImage: this.#stores.reference.toJSON()
    };
  }
}
