// Import Third-party Dependencies
import {
  registerConsoleFeatures,
  type CommandConsole,
  type ConsoleFeature,
  type RegistrationHandle
} from "@jolly-pixel/console";

// Import Internal Dependencies
import { brushConsole } from "../features/painting/brushConsole.ts";
import { keybindsConsole } from "../keybindings/keybindsConsole.ts";
import {
  textureConsole,
  textureShortcutsConsole
} from "../features/texture/textureConsole.ts";
import {
  mapChunksConsole,
  type MapChunksConsoleContext
} from "../map/mapChunksConsole.ts";
import { viewConsole } from "../scene/viewConsole.ts";
import type { VoxelMapEditing } from "../editing/VoxelMapEditing.ts";

// CONSTANTS
const kFeatures: readonly ConsoleFeature<MapConsoleContext>[] = [
  brushConsole,
  keybindsConsole,
  mapChunksConsole,
  textureConsole,
  textureShortcutsConsole,
  viewConsole
];

export type MapConsoleContext =
  & Pick<VoxelMapEditing, "state">
  & MapChunksConsoleContext;

export function mapConsole(
  commands: CommandConsole,
  context: MapConsoleContext
): RegistrationHandle {
  return registerConsoleFeatures(commands, kFeatures, context);
}
