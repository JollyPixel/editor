// Import Third-party Dependencies
import { PeerMirror } from "@jolly-pixel/editor.host";
import type { VoxelModelRoom } from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import {
  TRANSFORM_MODE_ORDER,
  type GizmoSpace,
  type TransformMode
} from "../features/transform/gizmo/gizmoTools.ts";
import type { TransformTool } from "../features/transform/TransformTool.ts";
import type { ModelBlocks } from "../scene/blocks/ModelBlocks.ts";
import {
  EDITOR_TABS,
  type AnimationFocusStore,
  type BlockSelectionStore,
  type EditorTab,
  type MaterialFocusStore,
  type TabStore
} from "../state/index.ts";

// CONSTANTS
const kGizmoSpaces: readonly GizmoSpace[] = ["local", "world"];

export interface ModelViewState {
  tab: EditorTab;
  mode: TransformMode;
  space: GizmoSpace;
  selected: string | null;
  material: string | null;
  animationSet: string | null;
  animationClip: string | null;
}

export interface MirrorViewOptions {
  room: VoxelModelRoom;
  tab: TabStore;
  tool: TransformTool;
  selection: BlockSelectionStore;
  blocks: Pick<ModelBlocks, "get">;
  materialFocus: MaterialFocusStore;
  animationFocus: AnimationFocusStore;
}

export function mirrorView(
  options: MirrorViewOptions
): () => void {
  const { room, tab, tool, selection, blocks, materialFocus, animationFocus } = options;

  function show(
    state: ModelViewState
  ): void {
    tab.activate(state.tab);
    tool.mode = state.mode;
    tool.space = state.space;
    const selected = state.selected !== null && blocks.get(state.selected) !== undefined ?
      state.selected :
      null;
    if (selected !== selection.selected) {
      selection.select(selected);
    }
    materialFocus.edit(state.material);
    if (state.animationSet !== null && state.animationClip !== null) {
      animationFocus.focusClip(state.animationSet, state.animationClip);
    }
    else {
      animationFocus.focusSet(state.animationSet);
    }
  }

  const mirror = new PeerMirror<ModelViewState>({
    room,
    decode: (value) => {
      if (typeof value !== "object" || value === null) {
        return undefined;
      }

      const selected: unknown = Reflect.get(value, "selected");
      const material: unknown = Reflect.get(value, "material");
      const animationSet: unknown = Reflect.get(value, "animationSet");
      const animationClip: unknown = Reflect.get(value, "animationClip");
      const shown = EDITOR_TABS.find((name) => name === Reflect.get(value, "tab"));
      const mode = TRANSFORM_MODE_ORDER.find((name) => name === Reflect.get(value, "mode"));
      const space = kGizmoSpaces.find((name) => name === Reflect.get(value, "space"));

      return shown === undefined || mode === undefined || space === undefined ?
        undefined :
        {
          tab: shown,
          mode,
          space,
          selected: typeof selected === "string" ? selected : null,
          material: typeof material === "string" ? material : null,
          animationSet: typeof animationSet === "string" ? animationSet : null,
          animationClip: typeof animationClip === "string" ? animationClip : null
        };
    },
    local: {
      read: () => {
        return {
          tab: tab.active,
          mode: tool.mode,
          space: tool.space,
          selected: selection.selected,
          material: materialFocus.edited,
          animationSet: animationFocus.focus.setId,
          animationClip: animationFocus.focus.clipId
        };
      },
      subscribe: (listener) => {
        const unsubscribe = [
          tab.subscribe("change", listener),
          tool.subscribe("change", listener),
          selection.subscribe("select", listener),
          materialFocus.subscribe("edit", listener),
          animationFocus.subscribe("change", listener)
        ];

        return () => {
          for (const release of unsubscribe) {
            release();
          }
        };
      }
    },
    adopt: show,
    release: (own) => show({
      ...own,
      selected: null
    })
  });

  return () => mirror.dispose();
}
