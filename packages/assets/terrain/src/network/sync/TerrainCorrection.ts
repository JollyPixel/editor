// Import Third-party Dependencies
import {
  ChunkCoord,
  type TerrainReader
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import { currentTier } from "../../model/command/chunkCommands.ts";
import {
  isTilePatchCommand,
  patchedTileKey,
  tileCommands
} from "../../model/command/TileCommands.ts";
import type { TerrainNetworkCommand } from "../types.ts";

export function admissibleTiles(
  state: TerrainReader,
  command: TerrainNetworkCommand
): TerrainNetworkCommand | null {
  if (!isTilePatchCommand(command)) {
    return command;
  }
  if (new Set(command.tiles.map(patchedTileKey)).size !== command.tiles.length) {
    return null;
  }

  const commands = tileCommands(command);
  const admitted = commands.filter(
    command,
    (tile) => commands.fits(state, tile) && commands.decode(tile) !== null
  );
  if (admitted.tiles.length === command.tiles.length) {
    return command;
  }

  return admitted.tiles.length === 0 ? null : { ...command, ...admitted };
}

export function correctTerrainCommand(
  state: TerrainReader,
  command: TerrainNetworkCommand,
  admitted: TerrainNetworkCommand | null
): TerrainNetworkCommand | null {
  if (!isTilePatchCommand(command)) {
    return null;
  }

  const kept = new Set(
    admitted !== null && isTilePatchCommand(admitted) ?
      admitted.tiles.map(patchedTileKey) :
      []
  );
  const commands = tileCommands(command);
  const refused = commands.filter(command, (tile) => !kept.has(patchedTileKey(tile)));
  const { clientId, seq, timestamp } = command;
  const correction = commands.current(state, refused);
  if (correction.tiles.length > 0) {
    return { clientId, seq, timestamp, ...correction };
  }
  if (admitted !== null) {
    return admitted;
  }

  const missing = refused.tiles.find(({ x, z }) => !state.knows(new ChunkCoord(x, z)));
  if (missing !== undefined) {
    return { clientId, seq, timestamp, action: "chunk-removed", x: missing.x, z: missing.z };
  }

  const changed = refused.tiles
    .map(({ x, z }) => state.chunk(new ChunkCoord(x, z)))
    .find((chunk) => chunk !== undefined);

  return changed === undefined ?
    null :
    { clientId, seq, timestamp, ...currentTier(changed) };
}
