// Import Internal Dependencies
import type { TerrainCommand } from "../types.ts";
import { CHUNK_COMMANDS } from "./chunkCommands.ts";
import { MATERIAL_COMMANDS } from "./materialCommands.ts";
import { PATCH_COMMANDS } from "./patchCommands.ts";
import { POI_COMMANDS } from "./poiCommands.ts";
import type {
  TerrainCommandSpec,
  TerrainCommandSpecs
} from "./TerrainCommandSpec.ts";

// CONSTANTS
const kTerrainCommands: TerrainCommandSpecs = {
  ...CHUNK_COMMANDS,
  ...PATCH_COMMANDS,
  ...MATERIAL_COMMANDS,
  ...POI_COMMANDS
};

export function terrainCommandSpec(
  command: TerrainCommand
): TerrainCommandSpec<TerrainCommand> {
  return kTerrainCommands[command.action];
}

export function terrainWriteKeys(
  command: TerrainCommand
): string[] {
  return terrainCommandSpec(command).writes(command).map(({ key }) => key);
}
