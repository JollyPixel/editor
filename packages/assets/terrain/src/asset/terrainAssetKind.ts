// Import Third-party Dependencies
import {
  arbitrated,
  InvalidAssetFileError,
  JSON_CONTENT_TYPE,
  JsonAssetFile,
  NO_OPTIONS_SCHEMA,
  type AssetKindHandler,
  type AssetKindPackage
} from "@jolly-pixel/asset-server";
import { InvalidEntryError } from "@jolly-pixel/asset.common";
import {
  ChunkCoord,
  MATERIAL_MAPS,
  type MaterialMap
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import {
  terrainFileSchema,
  TERRAIN_ASSET,
  TERRAIN_COMMAND,
  TERRAIN_EXTENSION,
  TERRAIN_KIND
} from "./terrain.ts";
import {
  terrainFile,
  terrainFileManifest
} from "./terrainFile.ts";
import {
  encodeChunkPart,
  loadChunkPart
} from "./terrainParts.ts";
import {
  acceptsTerrainCommand,
  applyTerrainCommand,
  loadTerrainManifest,
  terrainManifest
} from "../model/terrainState.ts";
import { GROUND_MATERIAL } from "../model/TerrainMaterials.ts";
import { TerrainModel } from "../model/TerrainModel.ts";
import {
  terrainCommandProtocol,
  terrainManifestSchema,
  terrainPartSchema
} from "../network/TerrainCommand.schema.ts";
import {
  admissibleTiles,
  correctTerrainCommand
} from "../network/TerrainCorrection.ts";
import {
  listedChunkPartIds,
  outsideCommand,
  touchedParts
} from "../network/chunkParts.ts";
import { terrainWriteKeys } from "../network/TerrainCommandKeys.ts";
import {
  TERRAIN_RELAY_SCHEMAS,
  type TerrainLiveMessage
} from "../network/TerrainLive.schema.ts";
import { TerrainLiveRelay } from "../network/TerrainLiveRelay.ts";
import { upcastTerrainCommand } from "../network/upcastTerrainCommand.ts";
import type {
  TerrainMaterialMap,
  TerrainNetworkCommand
} from "../network/types.ts";

// CONSTANTS
export const TERRAIN_PART_EXTENSION = ".bin";
export const TERRAIN_FILE = new JsonAssetFile({
  kind: TERRAIN_KIND,
  schema: terrainFileSchema,
  isInvalid: (error) => error instanceof InvalidEntryError
});

export function terrainAssetKind(): AssetKindHandler<
  TerrainModel,
  TerrainNetworkCommand,
  TerrainLiveMessage
> {
  return {
    kind: TERRAIN_KIND,
    extensions: {
      [TERRAIN_EXTENSION]: JSON_CONTENT_TYPE
    },

    create(): TerrainModel {
      const model = new TerrainModel();
      model.terrain.addChunk(new ChunkCoord(0, 0));
      model.materials.add(GROUND_MATERIAL);

      return model;
    },

    load(
      state: TerrainModel,
      content: Uint8Array
    ): void {
      TERRAIN_FILE.load(
        content,
        (file) => loadTerrainManifest(state, terrainFileManifest(file))
      );
    },

    clear(
      state: TerrainModel
    ): void {
      state.clear();
    },

    dependencies(
      state: TerrainModel
    ) {
      const maps = new Map<string, TerrainMaterialMap>();
      for (const material of state.materials.materials()) {
        for (const kind of MATERIAL_MAPS) {
          const map = material[kind];
          if (map !== null) {
            maps.set(`${map.kind}:${map.id}`, map);
          }
        }
      }

      return [...maps.values()];
    },

    rebind(
      state: TerrainModel,
      idMap: ReadonlyMap<string, string>
    ): void {
      for (const material of state.materials.materials()) {
        const changes: Partial<Record<MaterialMap, TerrainMaterialMap>> = {};
        for (const kind of MATERIAL_MAPS) {
          const map = material[kind];
          const id = map === null ? undefined : idMap.get(map.id);
          if (map !== null && id !== undefined) {
            changes[kind] = { ...map, id };
          }
        }
        if (Object.keys(changes).length > 0) {
          state.materials.update(material.id, changes);
        }
      }
    },

    serialize(
      state: TerrainModel
    ): Promise<Uint8Array> {
      return Promise.resolve(
        TERRAIN_FILE.encode(terrainFile(terrainManifest(state)))
      );
    },

    parts: {
      extension: {
        [TERRAIN_PART_EXTENSION]: "application/octet-stream"
      },
      touched: touchedParts,
      list: (manifest) => TERRAIN_FILE.decode(manifest).chunks.flatMap(listedChunkPartIds),
      load: (state, partId, content) => {
        if (!loadChunkPart(state, partId, content)) {
          throw new InvalidAssetFileError(
            TERRAIN_KIND,
            `part "${partId}" is not a valid chunk part`
          );
        }
      },
      serialize: (state, partId) => {
        const content = encodeChunkPart(state.terrain, partId);

        return content === null ?
          Promise.reject(new RangeError(`Terrain has no chunk "${partId}".`)) :
          Promise.resolve(content);
      }
    },

    commands: {
      eventType: TERRAIN_COMMAND,
      protocol: terrainCommandProtocol,
      relay: TERRAIN_RELAY_SCHEMAS,
      upcast: upcastTerrainCommand,

      apply(state, command) {
        applyTerrainCommand(state, command);
      },

      live({ state }) {
        const { arbitrate, restore } = arbitrated<TerrainNetworkCommand, TerrainModel>(state, {
          accepts: acceptsTerrainCommand,
          writes: (command) => {
            return { keys: terrainWriteKeys(command) };
          }
        });

        return {
          snapshotSchema: terrainManifestSchema,
          compressSnapshot: true,
          compressCommands: true,
          snapshot: () => terrainManifest(state),
          arbitrate: (command) => {
            const admissible = admissibleTiles(state.terrain, command);

            return admissible === null ? null : arbitrate(admissible);
          },
          correct: (command, admitted) => correctTerrainCommand(state.terrain, command, admitted),
          restore,
          relay: new TerrainLiveRelay(),
          parts: {
            schema: terrainPartSchema,
            compress: true,
            part: (partId) => encodeChunkPart(state.terrain, partId),
            outside: outsideCommand
          }
        };
      }
    }
  };
}

export const ASSET_KINDS: AssetKindPackage = {
  descriptors: [TERRAIN_ASSET],
  optionsSchema: NO_OPTIONS_SCHEMA,
  handlers: () => [terrainAssetKind()]
};
