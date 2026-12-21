// Import Third-party Dependencies
import { PeerMirror } from "@jolly-pixel/editor.host";
import type {
  SceneDocument,
  SceneRoom
} from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import type {
  GizmoMode,
  GizmoSettings,
  GizmoSpace
} from "../features/viewport/transform/GizmoSettings.ts";
import type {
  ComponentFocus,
  SelectionStore
} from "../state/SelectionStore.ts";

// CONSTANTS
const kGizmoModes: readonly GizmoMode[] = ["translate", "rotate", "scale"];
const kGizmoSpaces: readonly GizmoSpace[] = ["local", "world"];

export interface SceneViewState {
  mode: GizmoMode;
  space: GizmoSpace;
  selected: readonly string[];
  focused: ComponentFocus | null;
}

export interface MirrorViewOptions {
  room: SceneRoom;
  document: Pick<SceneDocument, "subscribe">;
  gizmo: GizmoSettings;
  selection: SelectionStore;
}

export function mirrorView(
  options: MirrorViewOptions
): () => void {
  const { room, document, gizmo, selection } = options;

  const mirror = new PeerMirror<SceneViewState>({
    room,
    decode: decodeSceneView,
    local: {
      read: () => {
        return {
          mode: gizmo.mode,
          space: gizmo.space,
          selected: selection.ids,
          focused: selection.focused
        };
      },
      subscribe: (listener) => {
        const unsubscribeGizmo = gizmo.subscribe("change", listener);
        const unsubscribeSelection = selection.subscribe("change", listener);

        return () => {
          unsubscribeGizmo();
          unsubscribeSelection();
        };
      }
    },
    adopt: (view) => {
      gizmo.mode = view.mode;
      gizmo.space = view.space;
      selection.show(view.selected, view.focused);
    },
    release: (own) => {
      gizmo.mode = own.mode;
      gizmo.space = own.space;
      selection.select([]);
    },
    arrivals: (listener) => {
      const unsubscribeChange = document.subscribe("change", listener);
      const unsubscribeReset = document.subscribe("reset", listener);

      return () => {
        unsubscribeChange();
        unsubscribeReset();
      };
    }
  });

  return () => mirror.dispose();
}

export function decodeSceneView(
  value: unknown
): SceneViewState | undefined {
  if (typeof value !== "object" || value === null) {
    return undefined;
  }

  const mode = kGizmoModes.find((name) => name === Reflect.get(value, "mode"));
  const space = kGizmoSpaces.find((name) => name === Reflect.get(value, "space"));
  const selected: unknown = Reflect.get(value, "selected");
  const focused: unknown = Reflect.get(value, "focused");
  if (mode === undefined || space === undefined || !Array.isArray(selected)) {
    return undefined;
  }

  const ownerId: unknown = typeof focused === "object" && focused !== null ?
    Reflect.get(focused, "ownerId") :
    undefined;
  const componentId: unknown = typeof focused === "object" && focused !== null ?
    Reflect.get(focused, "componentId") :
    undefined;

  return {
    mode,
    space,
    selected: selected.filter((id) => typeof id === "string"),
    focused: typeof ownerId === "string" && typeof componentId === "string" ?
      { ownerId, componentId } :
      null
  };
}
