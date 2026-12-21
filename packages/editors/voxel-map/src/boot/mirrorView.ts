// Import Third-party Dependencies
import { PeerMirror } from "@jolly-pixel/editor.host";
import type { VoxelMapRoom } from "@jolly-pixel/asset.voxel-map/client";

// Import Internal Dependencies
import type { MapBlocksets } from "../features/blocksets/MapBlocksets.ts";
import type { EditorMapSignals } from "../map/EditorMap.ts";
import {
  SELECT_MODES,
  type BlockSelection,
  type EditorTool,
  type SelectableBlocks,
  type SelectionStore,
  type SelectMode,
  type ToolStore
} from "../state/index.ts";

// CONSTANTS
const kTools: readonly EditorTool[] = ["brush", "select"];

export interface MapViewState {
  tool: EditorTool;
  selectMode: SelectMode;
  layer: string | null;
  block: number | null;
  blockset: string | null;
}

export interface MirrorViewOptions {
  room: VoxelMapRoom;
  tool: ToolStore;
  selection: SelectionStore;
  block: BlockSelection;
  blocks: () => SelectableBlocks;
  map: EditorMapSignals;
  blocksets: Pick<MapBlocksets, "activeBlocksetId" | "subscribe">;
}

export function mirrorView(
  options: MirrorViewOptions
): () => void {
  const { room, tool, selection, block, blocks, map, blocksets } = options;

  function show(
    state: MapViewState
  ): void {
    tool.selectMode = state.selectMode;
    tool.current = state.tool;
    if (state.layer !== null) {
      selection.selectKey(state.layer);
    }
    if (state.block !== null && blocks().has(state.block)) {
      block.id = state.block;
    }
    if (state.blockset !== null) {
      blocksets.activeBlocksetId = state.blockset;
    }
  }

  const mirror = new PeerMirror<MapViewState>({
    room,
    decode: (value) => {
      if (typeof value !== "object" || value === null) {
        return undefined;
      }

      const layer: unknown = Reflect.get(value, "layer");
      const blockId: unknown = Reflect.get(value, "block");
      const blockset: unknown = Reflect.get(value, "blockset");
      const known = kTools.find((name) => name === Reflect.get(value, "tool"));
      const mode = SELECT_MODES.find((name) => name === Reflect.get(value, "selectMode"));

      return known === undefined || mode === undefined ?
        undefined :
        {
          tool: known,
          selectMode: mode,
          layer: typeof layer === "string" ? layer : null,
          block: typeof blockId === "number" ? blockId : null,
          blockset: typeof blockset === "string" ? blockset : null
        };
    },
    local: {
      read: () => {
        return {
          tool: tool.current,
          selectMode: tool.selectMode,
          layer: selection.current?.key ?? null,
          block: block.id,
          blockset: blocksets.activeBlocksetId
        };
      },
      subscribe: (listener) => {
        const unsubscribe = [
          tool.subscribe("change", listener),
          tool.subscribe("selectMode", listener),
          selection.subscribe("change", listener),
          block.subscribe("change", listener),
          blocksets.subscribe("activeChange", listener)
        ];

        return () => {
          for (const release of unsubscribe) {
            release();
          }
        };
      }
    },
    adopt: show,
    release: show,
    arrivals: (listener) => {
      const unsubscribe = [
        map.subscribe("layerUpdated", listener),
        map.subscribe("blockRegistryChanged", listener),
        map.subscribe("reset", listener)
      ];

      return () => {
        for (const release of unsubscribe) {
          release();
        }
      };
    }
  });

  return () => mirror.dispose();
}
