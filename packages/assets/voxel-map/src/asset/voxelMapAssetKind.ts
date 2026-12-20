// Import Third-party Dependencies
import {
  describeErrors,
  SchemaParser
} from "@jolly-pixel/network";
import {
  arbitrated,
  InvalidAssetFileError,
  JSON_CONTENT_TYPE,
  kindOptionMeta,
  PASS_THROUGH_BUILD,
  type AssetKindHandler,
  type AssetKindPackage
} from "@jolly-pixel/asset-server";
import {
  applyVoxelWorldCommand,
  DEFAULT_CHUNK_SIZE,
  DEFAULT_TILE_SIZE,
  decodeVoxelWorld,
  deserializeVoxelWorld,
  encodeVoxelWorld,
  InvalidVoxelWorldError,
  parseVoxelWorld,
  serializeVoxelWorld,
  BlocksetList,
  VoxelWorld,
  type BlocksetAssetReference,
  type BlocksetDefinition,
  type VoxelWorldCommandTarget,
  type VoxelWorldJSON
} from "@jolly-pixel/voxel.renderer";
import {
  REGION_LAYOUTS,
  type RegionLayout
} from "@jolly-pixel/voxel.renderer/regions";
import * as z from "zod/mini";

// Import Internal Dependencies
import {
  VOXEL_MAP_ASSET,
  VOXEL_MAP_COMMAND,
  VOXEL_MAP_EXTENSION,
  VOXEL_MAP_KIND
} from "./voxelMap.ts";
import {
  blocksetAsset,
  BLOCKSET_ASSET,
  BLOCKSET_KIND,
  DEFAULT_BLOCKSET_GRID
} from "./blockset.ts";
import {
  blocksetAssetKind,
  type BlocksetAssetKindOptions
} from "./blocksetAssetKind.ts";
import { REGION_LAYOUT_LABELS } from "./regionOptions.ts";
import { summarizeVoxelChange } from "./summarizeVoxelChange.ts";
import {
  chunkSizeSchema,
  tileSizeSchema
} from "../network/schema.ts";
import {
  voxelCommandProtocol,
  voxelWorldSchema
} from "../network/voxelMap/VoxelCommand.schema.ts";
import { VOXEL_COMMAND_RULES } from "../network/voxelMap/VoxelCommandRules.ts";
import { correctVoxelCommand } from "../network/voxelMap/VoxelCorrection.ts";
import { upcastVoxelCommand } from "../network/voxelMap/upcastVoxelCommand.ts";
import type { VoxelMapNetworkCommand } from "../network/voxelMap/types.ts";

// CONSTANTS
const kDefaultLayerName = "Ground";
const kCompanionBlocksetId = "default";
const kWorldParser = new SchemaParser(voxelWorldSchema);
const kMaxSingleDrawFaces = 1_024;
const kPositiveIntegerSchema = z.int().check(z.minimum(1));
const kOptionsSchema = z.strictObject({
  blockset: z.optional(z.strictObject({
    tileSize: z.optional(
      tileSizeSchema.check(kindOptionMeta({ default: DEFAULT_TILE_SIZE }))
    ),
    defaultGrid: z.optional(
      z.object({
        x: kPositiveIntegerSchema,
        y: kPositiveIntegerSchema
      }).check(kindOptionMeta({
        title: "Default size (tiles)",
        default: DEFAULT_BLOCKSET_GRID
      }))
    )
  })),
  voxelmap: z.optional(z.strictObject({
    chunkSize: z.optional(
      chunkSizeSchema.check(kindOptionMeta({ default: DEFAULT_CHUNK_SIZE }))
    ),
    regions: z.optional(
      z.enum(REGION_LAYOUTS).check(kindOptionMeta({
        title: "Rendering regions",
        description: "Group chunks to draw them together. Center Y to combine floors across the grid.",
        default: "off",
        labels: REGION_LAYOUT_LABELS,
        runtime: true
      }))
    ),
    singleDrawMaxFaces: z.optional(
      z.int().check(z.minimum(0), z.maximum(kMaxSingleDrawFaces), kindOptionMeta({
        title: "Single draw face limit",
        description: "Draw opaque meshes up to this many faces in one call. Zero keeps directional culling.",
        default: 0,
        runtime: true
      }))
    )
  }))
});

export class VoxelMapState implements VoxelWorldCommandTarget {
  readonly world: VoxelWorld;
  readonly blocksets = new BlocksetList();

  constructor(
    chunkSize: number
  ) {
    this.world = new VoxelWorld(chunkSize);
  }

  toJSON(): VoxelWorldJSON {
    return serializeVoxelWorld(this.world, {
      blocksets: this.blocksets
    });
  }

  load(
    file: VoxelWorldJSON
  ): void {
    deserializeVoxelWorld(file, this.world, {
      blocksets: this.blocksets
    });
  }

  applyCommand(
    command: VoxelMapNetworkCommand
  ): void {
    switch (command.action) {
      case "world-replace":
        this.load(
          parseVoxelWorld(command.data)
        );
        break;
      default:
        applyVoxelWorldCommand(this, command);
    }
  }

  dependencies(): BlocksetAssetReference[] {
    return [...this.blocksets].flatMap(
      ({ asset }) => (asset === undefined ? [] : [{ ...asset }])
    );
  }

  clear(): void {
    this.world.clear();
    this.blocksets.clear();
  }
}

export interface VoxelMapFileOptions {
  chunkSize: number;
  blocksets?: Iterable<BlocksetDefinition>;
  layer?: string;
}

export function createVoxelMapFile(
  options: VoxelMapFileOptions
): VoxelWorldJSON {
  const {
    chunkSize,
    blocksets = [],
    layer = kDefaultLayerName
  } = options;

  const state = new VoxelMapState(chunkSize);
  for (const blockset of blocksets) {
    state.blocksets.add(blockset);
  }
  state.world.addLayer(layer);

  return state.toJSON();
}

export interface VoxelMapAssetKindOptions {
  chunkSize?: number;
  regions?: RegionLayout;
  singleDrawMaxFaces?: number;
}

export function voxelMapAssetKind(
  options: VoxelMapAssetKindOptions = {}
): AssetKindHandler<VoxelMapState, VoxelMapNetworkCommand> {
  const { chunkSize = DEFAULT_CHUNK_SIZE } = options;

  return {
    kind: VOXEL_MAP_KIND,
    extensions: {
      [VOXEL_MAP_EXTENSION]: JSON_CONTENT_TYPE
    },
    build: PASS_THROUGH_BUILD,
    companions: [
      {
        kind: BLOCKSET_KIND,
        link(state, blockset) {
          state.blocksets.add({
            id: kCompanionBlocksetId,
            asset: blocksetAsset(blockset.id)
          });
        }
      }
    ],

    create(): VoxelMapState {
      return new VoxelMapState(chunkSize);
    },

    load(
      state: VoxelMapState,
      content: Uint8Array
    ): void {
      let file: VoxelWorldJSON;
      try {
        file = decodeVoxelWorld(content);
      }
      catch (error) {
        if (!(error instanceof InvalidVoxelWorldError)) {
          throw error;
        }

        throw new InvalidAssetFileError(
          VOXEL_MAP_KIND,
          error.message,
          { cause: error }
        );
      }

      const result = kWorldParser.parse(file);
      if (result.err) {
        throw new InvalidAssetFileError(
          VOXEL_MAP_KIND,
          describeErrors(result.val)
        );
      }

      state.load(file);
    },

    clear(
      state: VoxelMapState
    ): void {
      state.clear();
    },

    serialize(
      state: VoxelMapState
    ): Promise<Uint8Array> {
      return Promise.resolve(
        encodeVoxelWorld(state.toJSON())
      );
    },

    dependencies(
      state: VoxelMapState
    ) {
      return state.dependencies();
    },

    summarizeChange(
      before: VoxelMapState,
      after: VoxelMapState
    ): string | null {
      return summarizeVoxelChange(before.world, after.world);
    },

    rebind(
      state: VoxelMapState,
      idMap: ReadonlyMap<string, string>
    ): void {
      state.blocksets.replace(
        state.blocksets.definitions().map((definition) => {
          const asset = definition.asset;
          if (asset === undefined) {
            return definition;
          }
          const id = idMap.get(asset.id);

          return id === undefined ? definition : {
            ...definition,
            asset: {
              ...asset,
              id
            }
          };
        })
      );
    },

    commands: {
      eventType: VOXEL_MAP_COMMAND,
      protocol: voxelCommandProtocol,
      upcast: upcastVoxelCommand,

      apply(state, command) {
        state.applyCommand(command);
      },

      live({ state }) {
        return {
          snapshotSchema: voxelWorldSchema,
          snapshot: () => state.toJSON(),
          ...arbitrated(state, VOXEL_COMMAND_RULES),
          correct: (command, admitted) => correctVoxelCommand(
            state,
            command,
            admitted
          ),
          broadcast(command) {
            const landedAsSent = command.action !== "blockset-added" ||
              state.blocksets.get(command.blockset.id)?.slot === command.blockset.slot;
            if (command.action === "world-replace" || !landedAsSent) {
              return {
                type: "snapshot",
                data: state.toJSON()
              };
            }

            return {
              type: "command",
              data: command
            };
          }
        };
      }
    }
  };
}

export interface VoxelMapAssetKindsOptions {
  blockset?: BlocksetAssetKindOptions;
  voxelmap?: VoxelMapAssetKindOptions;
}

export const ASSET_KINDS: AssetKindPackage<VoxelMapAssetKindsOptions> = {
  descriptors: [
    BLOCKSET_ASSET,
    VOXEL_MAP_ASSET
  ],
  optionsSchema: kOptionsSchema,
  handlers: (options = {}) => [
    blocksetAssetKind(options.blockset),
    voxelMapAssetKind(options.voxelmap)
  ]
};
