// Import Third-party Dependencies
import {
  isSceneInstance,
  OverrideChange,
  overrideEntries,
  type OverrideEntry,
  type SceneActorView,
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

type OverrideChanges = () => readonly (OverrideChange | null)[];

interface SourceDocument {
  document: SceneDocument;
  access: Pick<SceneAccess, "can">;
}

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

  canApplyToSource(
    instanceId: string
  ): boolean {
    return this.#sourceApply(instanceId) !== null;
  }

  applyLabel(
    instanceId: string
  ): string {
    return `Apply overrides to ${this.#sourceKind(instanceId)}`;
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

    const actor = this.#document.tree.actor(id);

    return actor !== undefined && isSceneInstance(actor) ? "instance" : "own";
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
    this.#commit("Revert overrides", () => this.#actorClears(id));
  }

  revertComponent(
    id: string
  ): void {
    this.#commit("Revert overrides", () => [this.#componentClear(id)]);
  }

  applyToSource(
    instanceId: string
  ): void {
    const apply = this.#sourceApply(instanceId);
    if (apply !== null) {
      this.#commit(`Apply to ${this.#sourceKind(instanceId)}`, apply);
    }
  }

  #sourceKind(
    instanceId: string
  ): "prefab" | "template" {
    return this.#document.tree.actor(instanceId)?.template === undefined ? "prefab" : "template";
  }

  #sourceApply(
    instanceId: string
  ): OverrideChanges | null {
    const instance = this.#document.tree.actor(instanceId);
    const source = instance === undefined ? null : this.#sourceDocument(instance);
    if (
      !this.#access.can("instances") ||
      instance === undefined ||
      source === null
    ) {
      return null;
    }

    const { tree } = source.document;
    const writes = new ActorWrites(source.document, source.access);
    const overrides = this.#sourceEntries(instance);
    if (
      overrides === null ||
      !overrides.every((override) => !tree.reaches(override.group, override.path) ||
        writes.canApply(override))
    ) {
      return null;
    }

    return () => overrides.map((override) => (
      !tree.reaches(override.group, override.path) || writes.apply(override) ?
        OverrideChange.clear(instance, override.group, override.path) :
        null
    ));
  }

  #sourceEntries(
    instance: SceneActorView
  ): OverrideEntry[] | null {
    const scope = Systems.InstanceScope.from(instance);
    const entries: OverrideEntry[] = [];
    for (const override of overrideEntries(instance.overrides)) {
      if (override.group === "actors") {
        entries.push(override);
        continue;
      }

      const { bindings, connections, ...entry } = override.entry;
      const sourceBindings = Systems.mapFilled(
        bindings ?? {},
        (binding) => scope.toSource(Systems.BindingTarget.from(binding))?.toFile() ?? null
      );
      const sourceConnections = Systems.mapFilled(
        connections ?? {},
        (connection) => Systems.SceneConnection.from(connection).toSource(scope)?.toFile() ?? null
      );
      if (
        losesEntry(sourceBindings, bindings) ||
        losesEntry(sourceConnections, connections)
      ) {
        return null;
      }
      entries.push({
        ...override,
        entry: {
          ...entry,
          ...bindings === undefined ? {} : { bindings: sourceBindings },
          ...connections === undefined ? {} : { connections: sourceConnections }
        }
      });
    }

    return entries;
  }

  #sourceDocument(
    instance: SceneActorView
  ): SourceDocument | null {
    if (instance.prefab !== undefined) {
      return this.#prefabs.prefab(instance.prefab.id);
    }

    const scene = instance.template?.scene;
    if (scene === undefined) {
      return instance.template === undefined ? null : {
        document: this.#document,
        access: this.#access
      };
    }

    return this.#prefabs.prefab(scene.id);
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
    changes: OverrideChanges
  ): void {
    if (!this.#access.can("instances")) {
      return;
    }

    this.#history.record(SCENE_HISTORY_SCOPE, label, () => {
      for (const change of changes()) {
        if (change !== null) {
          this.#document.override(change);
        }
      }
    });
  }
}

function losesEntry(
  mapped: Readonly<Record<string, unknown>>,
  record: Readonly<Record<string, unknown>> = {}
): boolean {
  return Object.entries(record).some(([key, value]) => value !== null && mapped[key] === null);
}
