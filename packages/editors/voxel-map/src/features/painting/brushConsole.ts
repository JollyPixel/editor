// Import Third-party Dependencies
import {
  bindProperty,
  type CommandConsole,
  type RegistrationHandle
} from "@jolly-pixel/console";

// Import Internal Dependencies
import {
  BRUSH_MAX_SIZE,
  BRUSH_MIN_SIZE,
  BRUSH_MODES,
  BRUSH_PATTERNS,
  ROTATION_MODES,
  type RotationMode
} from "../../state/index.ts";
import type { VoxelMapEditing } from "../../editing/VoxelMapEditing.ts";

// CONSTANTS
const kRotationValues = ROTATION_MODES.map(rotationValue);

export interface BrushConsoleContext {
  state: Pick<VoxelMapEditing["state"], "brush">;
}

export function brushConsole(
  commands: CommandConsole,
  { state: { brush } }: BrushConsoleContext
): RegistrationHandle {
  const namespace = commands.registerNamespace("brush", {
    description: "Voxel brush"
  });

  namespace.registerVariable("size", {
    type: "number",
    description: `Brush size in voxels, from ${BRUSH_MIN_SIZE} to ${BRUSH_MAX_SIZE}`,
    ...bindProperty(brush, "size")
  });
  namespace.registerVariable("mode", {
    type: "enum",
    description: "Build places blocks, replace repaints occupied cells",
    enumValues: BRUSH_MODES,
    ...bindProperty(brush, "mode")
  });
  namespace.registerVariable("pattern", {
    type: "enum",
    description: "Brush footprint shape",
    enumValues: BRUSH_PATTERNS,
    ...bindProperty(brush, "pattern")
  });
  namespace.registerVariable("rotationMode", {
    type: "enum",
    description: "Block rotation, auto or degrees counter-clockwise",
    enumValues: kRotationValues,
    get: () => rotationValue(brush.rotationMode),
    set: (value) => {
      const mode = ROTATION_MODES.find(
        (known) => rotationValue(known) === value
      );
      if (mode === undefined) {
        return false;
      }

      brush.rotationMode = mode;

      return undefined;
    }
  });
  namespace.registerVariable("flipY", {
    type: "boolean",
    description: "Place blocks upside down",
    ...bindProperty(brush, "flipY")
  });
  namespace.registerVariable("ghost", {
    type: "boolean",
    description: "Preview the block under the cursor, at size 1 only",
    ...bindProperty(brush, "ghost")
  });
  namespace.registerVariable("skyRadius", {
    type: "number",
    description: "Distance in voxels at which the brush aims into empty " +
      "sky, 0 to turn it off",
    ...bindProperty(brush, "skyRadius")
  });

  return namespace;
}

function rotationValue(
  mode: RotationMode
): string {
  return mode === "auto" ? mode : String(mode * 90);
}
