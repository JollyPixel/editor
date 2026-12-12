// Import Third-party Dependencies
import type { SceneTreeReader } from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import type { DrawnMesh } from "../../scene/drawnMeshes.ts";

export type RenderCostTree = Pick<
  SceneTreeReader,
  "actor" | "folder" | "template" | "ancestorIds" | "renderHints"
>;
export type RenderCostGroupKind = "scene" | "folder" | "template";

export interface RenderCostGroup {
  readonly id: string | null;
  readonly kind: RenderCostGroupKind;
  readonly name: string;
  readonly meshes: number;
  readonly materials: number;
  readonly batchedDraws: number;
  readonly batched: boolean;
}

export interface RenderCostSuggestion extends RenderCostGroup {
  readonly id: string;
  readonly savedDraws: number;
}

interface GroupTally {
  id: string | null;
  kind: RenderCostGroupKind;
  materials: Set<string>;
  runs: Set<string>;
  meshes: number;
  batched: boolean;
}

// CONSTANTS
const kMinimumSavedDraws = 2;

export class RenderCost {
  static readonly EMPTY = new RenderCost([], 0);

  readonly groups: readonly RenderCostGroup[];
  readonly materials: number;

  static measure(
    tree: RenderCostTree,
    meshes: Iterable<DrawnMesh>
  ): RenderCost {
    const tallies = new Map<string, GroupTally>();
    const materials = new Set<string>();
    const batching = new Map<string, boolean>();
    for (const mesh of meshes) {
      const { id, kind } = findGroup(tree, mesh.actorId);
      const key = `${kind}:${id ?? ""}`;
      const tally = tallies.get(key) ?? {
        id,
        kind,
        materials: new Set<string>(),
        runs: new Set<string>(),
        meshes: 0,
        batched: true
      };
      let batched = mesh.batch ?? batching.get(mesh.actorId);
      if (batched === undefined) {
        batched = tree.renderHints(mesh.actorId).batch;
        batching.set(mesh.actorId, batched);
      }
      tally.meshes++;
      tally.materials.add(mesh.material);
      tally.runs.add(`${mesh.material}|${mesh.geometry}`);
      tally.batched &&= batched;
      tallies.set(key, tally);
      materials.add(mesh.material);
    }

    const groups = [...tallies.values()]
      .map((tally) => toGroup(tree, tally))
      .sort((left, right) => right.meshes - left.meshes);

    return new RenderCost(groups, materials.size);
  }

  private constructor(
    groups: RenderCostGroup[],
    materials: number
  ) {
    this.groups = groups;
    this.materials = materials;
  }

  get meshes(): number {
    return this.groups.reduce((total, group) => total + group.meshes, 0);
  }

  get savedDraws(): number {
    let saved = 0;
    for (const suggestion of this.suggestions()) {
      saved += suggestion.savedDraws;
    }

    return saved;
  }

  * suggestions(): IterableIterator<RenderCostSuggestion> {
    for (const { id, ...group } of this.groups) {
      const savedDraws = group.meshes - group.batchedDraws;
      if (id !== null && !group.batched && savedDraws >= kMinimumSavedDraws) {
        yield {
          ...group,
          id,
          savedDraws
        };
      }
    }
  }
}

function findGroup(
  tree: RenderCostTree,
  actorId: string
): Pick<GroupTally, "id" | "kind"> {
  const reference = tree.actor(actorId)?.template;
  const isLocal = reference !== undefined && reference.scene === undefined;
  if (isLocal && tree.template(reference.id) !== undefined) {
    return {
      id: reference.id,
      kind: "template"
    };
  }

  for (const ancestorId of tree.ancestorIds(actorId)) {
    const templateRoot = tree.template(ancestorId);
    if (templateRoot !== undefined) {
      return {
        id: ancestorId,
        kind: "template"
      };
    }
    if (tree.folder(ancestorId) !== undefined) {
      return {
        id: ancestorId,
        kind: "folder"
      };
    }
  }

  return {
    id: null,
    kind: "scene"
  };
}

function toGroup(
  tree: RenderCostTree,
  tally: GroupTally
): RenderCostGroup {
  return {
    id: tally.id,
    kind: tally.kind,
    name: groupName(tree, tally),
    meshes: tally.meshes,
    materials: tally.materials.size,
    batchedDraws: tally.runs.size,
    batched: tally.batched
  };
}

function groupName(
  tree: RenderCostTree,
  { id, kind }: GroupTally
): string {
  if (id === null) {
    return "Scene";
  }

  return (kind === "template" ? tree.template(id)?.name : tree.folder(id)?.name) ?? id;
}
