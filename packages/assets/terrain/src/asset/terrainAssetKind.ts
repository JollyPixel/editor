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
import { bytesSchema } from "@jolly-pixel/network";
import {
  ChunkCoord,
  ChunkGrid,
  GROUND_MATERIAL,
  InvalidTerrainEntryError,
  loadTerrainManifest,
  MATERIAL_MAPS,
  terrainManifest,
  TerrainModel,
  type MaterialMap,
  type TerrainMaterialMap
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import {
  TERRAIN_ASSET,
  TERRAIN_COMMAND,
  TERRAIN_EXTENSION,
  TERRAIN_KIND
} from "./terrain.ts";
import {
  terrainFile,
  terrainFileManifest,
  terrainFileSchema
} from "./terrainFile.ts";
import {
  TERRAIN_PACK_CONTENT_TYPE,
  TerrainPack
} from "./TerrainPack.ts";
import { ChunkPart } from "../model/ChunkPart.ts";
import {
  terrainCommandSpec,
  terrainWriteKeys
} from "../model/command/terrainCommands.ts";
import { terrainManifestSchema } from "../model/TerrainCommand.schema.ts";
import {
  TERRAIN_RELAY_SCHEMAS,
  type TerrainLiveMessage
} from "../network/live/TerrainLive.schema.ts";
import { TerrainLiveRelay } from "../network/live/TerrainLiveRelay.ts";
import { terrainCommandProtocol } from "../network/protocol/terrainCommandProtocol.ts";
import { upcastTerrainCommand } from "../network/protocol/upcastTerrainCommand.ts";
import {
  admissibleTiles,
  correctTerrainCommand
} from "../network/sync/TerrainCorrection.ts";
import type { TerrainNetworkCommand } from "../network/types.ts";

// CONSTANTS
export const TERRAIN_PART_EXTENSION = ".bin";
export const TERRAIN_FILE = new JsonAssetFile({
  kind: TERRAIN_KIND,
  schema: terrainFileSchema,
  isInvalid: (error) => error instanceof InvalidTerrainEntryError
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

    build: {
      type: TERRAIN_PACK_CONTENT_TYPE,
      build: (state) => Promise.resolve(TerrainPack.capture(state).toBytes())
    },

    parts: {
      extension: {
        [TERRAIN_PART_EXTENSION]: "application/octet-stream"
      },
      touched: (command) => (terrainCommandSpec(command).parts?.(command) ?? []).map(({ id }) => id),
      list: (manifest) => TERRAIN_FILE.decode(manifest).chunks
        .flatMap(ChunkPart.listed)
        .map(({ id }) => id),
      load: ({ terrain }, partId, content) => {
        const part = ChunkPart.parse(partId);
        const decoded = part?.decode(content) ?? null;
        if (part === null || decoded === null) {
          throw new InvalidAssetFileError(
            TERRAIN_KIND,
            `part "${partId}" is not a valid chunk part`
          );
        }

        const { coord } = part;
        const { heights, splat, holes } = decoded;
        if (heights !== undefined && terrain.knows(coord)) {
          terrain.loadChunk(coord, { heights });
        }
        if (splat !== undefined && terrain.has(coord)) {
          terrain.loadSplat(coord, splat);
        }
        if (
          holes !== undefined &&
          terrain.chunk(coord)?.tier === ChunkGrid.fromHoleBytes(holes.length)?.tier
        ) {
          terrain.loadHoles(coord, holes);
        }
      },
      serialize: (state, partId) => {
        const content = ChunkPart.parse(partId)?.encode(state.terrain) ?? null;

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
        terrainCommandSpec(command).apply(state, command, () => true);
      },

      live({ state }) {
        const { arbitrate, restore } = arbitrated<TerrainNetworkCommand, TerrainModel>(state, {
          accepts: (model, command) => terrainCommandSpec(command).accepts(model, command),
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
            schema: bytesSchema,
            compress: true,
            part: (partId) => ChunkPart.parse(partId)?.encode(state.terrain) ?? null,
            outside: (command) => {
              const spec = terrainCommandSpec(command);
              const outside = spec.outside === undefined ? command : spec.outside(command, state.terrain);
              if (outside === null) {
                return null;
              }
              const { clientId, seq, timestamp, basis } = command;

              return outside.action === command.action ?
                { ...command, ...outside } :
                { ...outside, clientId, seq, timestamp, ...(basis === undefined ? {} : { basis }) };
            }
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
