// Import Third-party Dependencies
import {
  OverrideChange,
  overrideEntries,
  type SceneDocument
} from "@jolly-pixel/asset.scene/client";
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import type { SceneAccess } from "../access/SceneAccess.ts";
import { ActorWrites } from "./ActorWrites.ts";
import {
  SCENE_HISTORY_SCOPE,
  type SceneHistory
} from "../features/history/sceneHistory.ts";
import type { PrefabScenes } from "../scene/PrefabScenes.ts";
import type { SceneLiveView } from "./SceneEditing.ts";

export type ActorRole = "own" | "instance" | "inner";

export interface InstanceOverridesOptions {
  document: SceneDocument;
  history: Pick<SceneHistory, "record">;
  live: Pick<SceneLiveView, "expandedActor">;
  prefabs: Pick<PrefabScenes, "prefab" | "subscribe">;
  access: Pick<SceneAccess, "can">;
}

type PrefabApply = () => (OverrideChange | null)[];

export class InstanceOverrides {
  #document: SceneDocument;
  #history: Pick<SceneHistory, "record">;
  #live: Pick<SceneLiveView, "expandedActor">;
  #prefabs: Pick<PrefabScenes, "prefab" | "subscribe">;
  #access: Pick<SceneAccess, "can">;

  constructor(
    options: InstanceOverridesOptions
  ) {
    this.#document = options.document;
    this.#history = options.history;
    this.#live = options.live;
    this.#prefabs = options.prefabs;
    this.#access = options.access;
  }

  canApplyToPrefab(
    instanceId: string
  ): boolean {
    return this.#prefabApply(instanceId) !== null;
  }

  subscribe(
    listener: () => void
  ): () => void {
    return this.#prefabs.subscribe("accessChange", listener);
  }

  role(
    id: string
  ): ActorRole {
    if (Systems.InstancePath.parse(id) !== null) {
      return "inner";
    }

    return this.#document.tree.actor(id)?.prefab === undefined ? "own" : "instance";
  }

  exists(
    id: string
  ): boolean {
    return this.#document.tree.has(id) || this.#live.expandedActor(id) !== null;
  }

  actorOverridden(
    id: string
  ): boolean {
    return this.#actorClears(id).length > 0;
  }

  componentOverridden(
    id: string
  ): boolean {
    return this.#componentClear(id) !== null;
  }

  revertActor(
    id: string
  ): void {
    this.#commit("Revert overrides", this.#actorClears(id));
  }

  revertComponent(
    id: string
  ): void {
    this.#commit("Revert overrides", [this.#componentClear(id)]);
  }

  applyToPrefab(
    instanceId: string
  ): void {
    const apply = this.#prefabApply(instanceId);
    if (apply !== null) {
      this.#commit("Apply to prefab", apply());
    }
  }

  #prefabApply(
    instanceId: string
  ): PrefabApply | null {
    const instance = this.#document.tree.actor(instanceId);
    const prefab = instance?.prefab === undefined ?
      null :
      this.#prefabs.prefab(instance.prefab.id);
    if (
      !this.#access.can("instances") ||
      instance === undefined ||
      prefab === null
    ) {
      return null;
    }

    const { tree } = prefab.document;
    const writes = new ActorWrites(prefab.document, prefab.access);
    const overrides = overrideEntries(instance.overrides);
    if (!overrides.every((override) => !tree.reaches(override.group, override.path) ||
      writes.canApply(override))) {
      return null;
    }

    return () => overrides.map((override) => (
      !tree.reaches(override.group, override.path) || writes.apply(override) ?
        OverrideChange.clear(instance, override.group, override.path) :
        null
    ));
  }

  #actorClears(
    id: string
  ): OverrideChange[] {
    const target = Systems.InstancePath.parse(id);
    const instance = this.#document.tree.actor(target?.instanceId ?? id);
    if (instance === undefined) {
      return [];
    }
    if (target === null) {
      return OverrideChange.clearAll(instance);
    }

    const actor = this.#live.expandedActor(id);

    return [
      OverrideChange.clear(instance, "actors", target.path),
      ...(actor?.components ?? []).map(({ id: componentId }) => this.#componentClear(componentId))
    ].filter((clear) => clear !== null);
  }

  #componentClear(
    id: string
  ): OverrideChange | null {
    const target = Systems.InstancePath.parse(id);
    const instance = target === null ? undefined : this.#document.tree.actor(target.instanceId);

    return target === null || instance === undefined ?
      null :
      OverrideChange.clear(instance, "components", target.path);
  }

  #commit(
    label: string,
    changes: readonly (OverrideChange | null)[]
  ): void {
    const committed = changes.filter((change) => change !== null);
    if (!this.#access.can("instances") || committed.length === 0) {
      return;
    }

    this.#history.record(SCENE_HISTORY_SCOPE, label, () => {
      for (const change of committed) {
        this.#document.override(change);
      }
    });
  }
}
