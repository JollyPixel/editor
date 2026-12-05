// Import Third-party Dependencies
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
  SCENE_EXTENSION
} from "./scene.ts";
import {
  compactSceneFile,
  compactSceneFileSchema,
  expandSceneFile,
  sceneFile,
  sceneGameFile
} from "./sceneFile.ts";
import { SCENE_KIND } from "../model/kinds.ts";
import { SceneFootprint } from "../model/command/SceneFootprint.ts";
import { SceneTree } from "../model/tree/SceneTree.ts";
import { sceneAssetReferences } from "../model/tree/sceneReferences.ts";
import { sceneSnapshotSchema } from "../model/SceneCommand.schema.ts";
import { sceneCommandProtocol } from "../network/sceneCommandProtocol.ts";
import { upcastSceneCommand } from "../network/upcastSceneCommand.ts";
import type { SceneNetworkCommand } from "../network/types.ts";

// CONSTANTS
export const SCENE_FILE = new JsonAssetFile({
  kind: SCENE_KIND,
  schema: compactSceneFileSchema,
  expand: expandSceneFile,
  compact: compactSceneFile,
  isInvalid: (error) => error instanceof InvalidEntryError
});

export function sceneAssetKind(): AssetKindHandler<
  SceneTree,
  SceneNetworkCommand
> {
  return {
    kind: SCENE_KIND,
    extensions: {
      [SCENE_EXTENSION]: JSON_CONTENT_TYPE
    },
    build: {
      build: (tree) => Promise.resolve(
        new TextEncoder().encode(JSON.stringify(sceneGameFile(tree)))
      )
    },

    create(
      assetId: string
    ): SceneTree {
      const tree = new SceneTree({ sceneId: assetId });
      tree.load(createSceneFile());

      return tree;
    },

    load(
      tree: SceneTree,
      content: Uint8Array
    ): void {
      SCENE_FILE.load(content, (file) => tree.load(file));
    },

    clear(
      tree: SceneTree
    ): void {
      tree.clear();
    },

    serialize(
      tree: SceneTree
    ): Promise<Uint8Array> {
      return Promise.resolve(
        SCENE_FILE.encode(sceneFile(tree))
      );
    },

    dependencies(
      tree: SceneTree
    ) {
      return sceneAssetReferences(tree);
    },

    rebind(
      tree: SceneTree,
      idMap: ReadonlyMap<string, string>
    ): void {
      tree.rebind(idMap);
    },

    commands: {
      eventType: SCENE_COMMAND,
      protocol: sceneCommandProtocol,
      upcast: upcastSceneCommand,

      apply(tree, command) {
        tree.apply(command);
      },

      live({ state }) {
        return {
          snapshotSchema: sceneSnapshotSchema,
          snapshot: () => state.toJSON(),
          ...arbitrated(state, {
            accepts: (tree, command) => tree.accepts(command),
            writes: (command, tree) => {
              const footprint = tree === undefined ?
                SceneFootprint.unknown(command) :
                SceneFootprint.capture(tree, command);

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
