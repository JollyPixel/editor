// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import type { AssetReferenceData } from "@jolly-pixel/asset";
import { SceneDocument } from "@jolly-pixel/asset.scene/client";
import type { Systems } from "@jolly-pixel/ecs";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import { ActorWrites } from "#src/editing/ActorWrites.ts";
import { InstanceOverrides } from "#src/editing/InstanceOverrides.ts";
import {
  SceneActions,
  type SceneActionsOptions
} from "#src/editing/SceneActions.ts";
import {
  SceneClipboard,
  type SceneClipboardOptions
} from "#src/editing/SceneClipboard.ts";
import type {
  SceneAssetSlots,
  SceneEditAssets,
  SceneEditing
} from "#src/editing/SceneEditing.ts";
import { TemplateActions } from "#src/editing/TemplateActions.ts";
import { createSceneHistory } from "#src/features/history/sceneHistory.ts";
import { GizmoSettings } from "#src/features/viewport/transform/GizmoSettings.ts";
import { TemplateLibraries } from "#src/scene/TemplateLibraries.ts";
import type { AnchorPicksEvents } from "#src/state/AnchorPicks.ts";
import { LayerNamesStore } from "#src/state/LayerNamesStore.ts";
import { PresenceStore } from "#src/state/PresenceStore.ts";
import { SceneDraft } from "#src/state/SceneDraft.ts";
import { SelectionStore } from "#src/state/SelectionStore.ts";
import {
  ANCHORED_COMPONENTS,
  createProbeBinding
} from "./probeComponents.ts";
import { TestSceneAccess } from "./sceneAccess.ts";
import type { TestBindingOptions } from "./sceneBinding.ts";
import { createSceneComponents } from "./sceneComponents.ts";

export interface TestEditingOptions extends TestBindingOptions {
  components?: SceneEditing["components"];
  picked?: AssetReferenceData | null;
  assets?: SceneActionsOptions["assets"] & Partial<Pick<SceneEditAssets, "gameSignals">>;
  shell?: boolean;
  system?: SceneClipboardOptions["system"];
}

export function createSceneEditing(
  document = new SceneDocument(),
  options: TestEditingOptions = {}
) {
  const {
    components = createSceneComponents(ANCHORED_COMPONENTS),
    picked = null,
    assets = {
      resolve: () => null,
      ready: () => Promise.resolve()
    },
    shell = true
  } = options;
  const bound = createProbeBinding(document, options);
  const { binding: live, isolation, prefabs } = bound;
  const world: Systems.World = bound.world;
  const access = new TestSceneAccess();
  const history = createSceneHistory(document);
  const selection = new SelectionStore(document, live);
  const writes = new ActorWrites(document, access);
  const libraries = new TemplateLibraries({ document, prefabs });
  const picks: string[] = [];
  const opened: [AssetReferenceData, string | undefined][] = [];
  const catalog = new Set<() => void>();
  let assetName = "Overworld";
  function pick(
    kind: string
  ): Promise<AssetReferenceData | null> {
    picks.push(kind);

    return Promise.resolve(picked);
  }
  const assetSlots: SceneAssetSlots = {
    name: () => assetName,
    canLoad: () => true,
    pick: (type) => pick(type.kind.value),
    pickScene: () => pick("scene"),
    canInclude: ({ id }) => id !== "loop",
    open: shell ? (reference, reveal) => opened.push([reference, reveal]) : null,
    subscribe: (listener) => {
      catalog.add(listener);

      return () => catalog.delete(listener);
    }
  };
  const shared = {
    document,
    access,
    history,
    selection,
    components,
    live,
    prefabs,
    isolation,
    libraries,
    assetSlots,
    assets: {
      gameSignals: () => null,
      ...assets
    }
  };
  const logged: unknown[] = [];
  const editing = {
    ...shared,
    clipboard: new SceneClipboard({
      ...shared,
      sceneId: "level",
      log: { push: (content) => String(logged.push(content)) },
      system: options.system
    }),
    overrides: new InstanceOverrides(shared),
    actions: new SceneActions(shared),
    templates: new TemplateActions(shared),
    draft: new SceneDraft({ document, view: live, writes }),
    anchorPicks: new Emitter<AnchorPicksEvents>(),
    presence: new PresenceStore(),
    layerNames: new LayerNamesStore(),
    gizmo: new GizmoSettings(),
    preferences: bound.preferences,
    preview: bound.preview
  };
  const commands: string[] = [];
  document.on("change", ({ command }) => commands.push(command.action));

  return {
    ...bound,
    ...editing,
    world,
    editing: editing as unknown as SceneEditing,
    writes,
    commands,
    picks,
    opened,
    logged,
    scene: world.sceneManager.graph.scene,
    addBox(
      actorId: string,
      size: [number, number, number] = [2, 2, 2]
    ): THREE.Mesh {
      const actor = live.actor(actorId);
      assert.ok(actor);
      const box = new THREE.Mesh(new THREE.BoxGeometry(...size));
      actor.node.object3D.add(box);
      world.sceneManager.graph.scene.updateMatrixWorld(true);

      return box;
    },
    renameAsset(
      name: string
    ): void {
      assetName = name;
      for (const listener of catalog) {
        listener();
      }
    }
  };
}

export function actorNames(
  document: SceneDocument
): string[] {
  return Array.from(document.tree.actors(), ({ name }) => name);
}
