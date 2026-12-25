// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Preferences } from "@jolly-pixel/preferences";
import {
  BlockRegistry,
  BlockShapeRegistry,
  BlocksetSlot,
  resolveBlockDefinition,
  type BlockDefinition,
  type ResolvedBlockDefinition,
  type TileRect,
  type TileRef,
  type VoxelView
} from "@jolly-pixel/voxel.renderer";
import {
  UVMap,
  type UVRegion
} from "@jolly-pixel/pixel-draw.renderer";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import { BlockUvBridge } from "../../../../src/features/texture/bridge/BlockUvBridge.ts";
import {
  BlockSelection,
  UvSyncStore,
  type UvSyncMode
} from "../../../../src/state/index.ts";
import type { EditorMapEvents } from "../../../../src/map/EditorMap.ts";

export function rect(
  x: number,
  y: number,
  width = 16,
  height = 16
): TileRect {
  return {
    x,
    y,
    width,
    height
  };
}

export function tile(
  col: number,
  row: number,
  blocksetId = "atlas"
): TileRef {
  return {
    col,
    row,
    blocksetId
  };
}

export function atlasBlock(
  patch: Partial<BlockDefinition> = {}
): ResolvedBlockDefinition {
  return resolveBlockDefinition({
    id: 1,
    name: "Block",
    shapeId: "cube",
    defaultTexture: tile(0, 0),
    ...patch
  });
}

export class BridgeSession {
  readonly uv = new UVMap({
    getCanvasSize: () => {
      return { x: 256, y: 256 };
    }
  });

  readonly blocks: BlockRegistry;
  readonly shapes = BlockShapeRegistry.createDefault();
  readonly selection = new BlockSelection();
  readonly editorMap = new Emitter<EditorMapEvents>();
  readonly uvSync = new UvSyncStore(new Preferences());
  readonly writes: number[] = [];
  readonly bridge: BlockUvBridge;

  constructor(
    blocks: ResolvedBlockDefinition[] = [atlasBlock()],
    mode: UvSyncMode = "commit"
  ) {
    this.blocks = new BlockRegistry(blocks);
    this.uvSync.value = mode;
    const view = {
      document: {
        blocks: this.blocks,
        defineBlock: (block: ResolvedBlockDefinition) => {
          this.redefine(block);
          this.writes.push(block.id);
        }
      },
      shapes: this.shapes
    };
    this.bridge = new BlockUvBridge(this.uv, view as unknown as VoxelView, {
      block: this.selection,
      editorMap: this.editorMap,
      uvSync: this.uvSync
    });
    this.activate();
  }

  static shaped(
    shapeId: string,
    patch: Partial<BlockDefinition> = {}
  ): BridgeSession {
    return new BridgeSession([
      atlasBlock({
        shapeId,
        defaultTexture: tile(2, 1),
        ...patch
      })
    ]);
  }

  get block(): ResolvedBlockDefinition {
    const block = this.blocks.get(1);
    assert.ok(block);

    return block;
  }

  get region(): UVRegion {
    const region = this.uv.get("block-1");
    assert.ok(region);

    return region;
  }

  activate(
    id = "atlas",
    slot = 0,
    tileSize = 16
  ): void {
    this.bridge.activateBlockset(new BlocksetSlot({ id, slot }), tileSize);
  }

  redefine(
    block: ResolvedBlockDefinition
  ): void {
    this.blocks.register(block);
    this.editorMap.emit("blockRegistryChanged", "redefined");
  }
}
