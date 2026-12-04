// Import Third-party Dependencies
import type { AssetReferenceData } from "@jolly-pixel/asset";
import {
  arbitrated,
  JSON_CONTENT_TYPE,
  JsonAssetFile,
  NO_OPTIONS_SCHEMA,
  type AssetKindHandler,
  type AssetKindPackage
} from "@jolly-pixel/asset-server";
import { InvalidEntryError } from "@jolly-pixel/asset.common";

// Import Internal Dependencies
import {
  createSceneFile,
  SCENE_ASSET,
  SCENE_COMMAND,
  SCENE_EXTENSION,
  SCENE_FILE_VERSION,
  SCENE_GAME_FILE_VERSION,
  SCENE_KIND,
  type SceneFile,
  type SceneGameFile
} from "./scene.ts";
import {
  compactSceneFile,
  compactSceneFileSchema,
  expandSceneFile
} from "./sceneFile.ts";
import { SceneFootprint } from "../model/footprint/SceneFootprint.ts";
import {
  SceneTree,
  type SceneTreeOptions
} from "../model/tree/SceneTree.ts";
import {
  sceneCommandProtocol,
  sceneSnapshotSchema
} from "../network/SceneCommand.schema.ts";
import { upcastSceneCommand } from "../network/upcastSceneCommand.ts";
import type {
  SceneCommand,
  SceneNetworkCommand,
  SceneSnapshot
} from "../network/types.ts";

// CONSTANTS
export const SCENE_FILE = new JsonAssetFile({
  kind: SCENE_KIND,
  schema: compactSceneFileSchema,
  expand: expandSceneFile,
  compact: compactSceneFile,
  isInvalid: (error) => error instanceof InvalidEntryError
});

export class SceneState {
  #tree: SceneTree;

  constructor(
    options: SceneTreeOptions = {}
  ) {
    this.#tree = new SceneTree(options);
  }

  load(
    file: SceneFile
  ): void {
    this.#tree.load(file);
  }

  clear(): void {
    this.#tree.clear();
  }

  accepts(
    command: SceneCommand
  ): boolean {
    return this.#tree.accepts(command);
  }

  footprint(
    command: SceneCommand
  ): SceneFootprint {
    return SceneFootprint.capture(this.#tree, command);
  }

  applyCommand(
    command: SceneCommand
  ): void {
    this.#tree.apply(command);
  }

  dependencies(): AssetReferenceData[] {
    return this.#tree.references();
  }

  rebind(
    idMap: ReadonlyMap<string, string>
  ): void {
    this.#tree.rebind(idMap);
  }

  snapshot(): SceneSnapshot {
    return this.#tree.toJSON();
  }

  toJSON(): SceneFile {
    return {
      version: SCENE_FILE_VERSION,
      ...this.snapshot()
    };
  }

  toGameJSON(): SceneGameFile {
    return {
      version: SCENE_GAME_FILE_VERSION,
      environment: this.#tree.environment,
      actors: this.#tree.gameActors()
    };
  }
}

export function sceneAssetKind(): AssetKindHandler<
  SceneState,
  SceneNetworkCommand
> {
  return {
    kind: SCENE_KIND,
    extensions: {
      [SCENE_EXTENSION]: JSON_CONTENT_TYPE
    },
    build: {
      build: (state) => Promise.resolve(
        new TextEncoder().encode(JSON.stringify(state.toGameJSON()))
      )
    },

    create(
      assetId: string
    ): SceneState {
      const state = new SceneState({ sceneId: assetId });
      state.load(createSceneFile());

      return state;
    },

    load(
      state: SceneState,
      content: Uint8Array
    ): void {
      SCENE_FILE.load(content, (file) => state.load(file));
    },

    clear(
      state: SceneState
    ): void {
      state.clear();
    },

    serialize(
      state: SceneState
    ): Promise<Uint8Array> {
      return Promise.resolve(
        SCENE_FILE.encode(state.toJSON())
      );
    },

    dependencies(
      state: SceneState
    ) {
      return state.dependencies();
    },

    rebind(
      state: SceneState,
      idMap: ReadonlyMap<string, string>
    ): void {
      state.rebind(idMap);
    },

    commands: {
      eventType: SCENE_COMMAND,
      protocol: sceneCommandProtocol,
      upcast: upcastSceneCommand,

      apply(state, command) {
        state.applyCommand(command);
      },

      live({ state }) {
        return {
          snapshotSchema: sceneSnapshotSchema,
          snapshot: () => state.snapshot(),
          ...arbitrated(state, {
            accepts: (scene, command) => scene.accepts(command),
            writes: (command, scene) => {
              const footprint = scene?.footprint(command) ?? SceneFootprint.unknown(command);

              return { keys: footprint.conflictRefs().map((ref) => ref.key) };
            }
          })
        };
      }
    }
  };
}

export const ASSET_KINDS: AssetKindPackage = {
  descriptors: [SCENE_ASSET],
  optionsSchema: NO_OPTIONS_SCHEMA,
  handlers: () => [sceneAssetKind()]
};
