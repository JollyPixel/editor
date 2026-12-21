// Import Internal Dependencies
import type {
  GizmoMode,
  GizmoSpace
} from "../features/viewport/transform/GizmoSettings.ts";
import type { ComponentFocus } from "../state/SelectionStore.ts";

// CONSTANTS
const kGizmoModes: readonly GizmoMode[] = ["translate", "rotate", "scale"];
const kGizmoSpaces: readonly GizmoSpace[] = ["local", "world"];

export interface SceneViewState {
  mode: GizmoMode;
  space: GizmoSpace;
  selected: readonly string[];
  focused: ComponentFocus | null;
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
