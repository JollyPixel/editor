// Import Third-party Dependencies
import {
  KeyedGuard,
  type HistoryRegistration
} from "@jolly-pixel/history";
import {
  CHUNK_CHANNELS,
  type ChunkChannel
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import {
  terrainCommandSpec,
  terrainWriteKeys
} from "../model/command/terrainCommands.ts";
import {
  isTilePatchCommand,
  patchedTileKey,
  TILE_COMMANDS,
  type EncodedTile,
  type TileCommands
} from "../model/command/TileCommands.ts";
import type { TerrainDocument } from "../model/TerrainDocument.ts";
import type { TerrainImage } from "../model/TerrainImage.ts";
import type { TerrainCommand } from "../model/types.ts";

// CONSTANTS
const kDefaultId = "terrain";

export interface TerrainHistoryRegistrationOptions<TScope extends string> {
  /**
   * @default "terrain"
   */
  id?: string;
  scope: TScope;
}

export function terrainHistoryRegistration<TScope extends string>(
  document: TerrainDocument,
  options: TerrainHistoryRegistrationOptions<TScope>
): HistoryRegistration<TScope, TerrainCommand, TerrainImage> {
  const { id = kDefaultId, scope } = options;

  return {
    id,
    document,
    keys: {
      written: ({ command }) => terrainWriteKeys(command),
      guard: (commands) => new KeyedGuard(commands.flatMap(
        (command) => terrainCommandSpec(command).writes(command).map(({ key, read }) => {
          return { key, read: () => read(document) };
        })
      ))
    },
    resolveScope: () => scope,
    label: ({ command }) => terrainCommandSpec(command).label,
    compact: (commands) => (commands.every((command) => document.isPaired(command)) ?
      [...commands] :
      [
        ...commands.filter((command) => !isTilePatchCommand(command)),
        ...CHUNK_CHANNELS.flatMap((channel) => latestPatches(TILE_COMMANDS[channel], commands))
      ])
  };
}

function latestPatches<TName extends ChunkChannel>(
  tileCommands: TileCommands<TName>,
  commands: readonly TerrainCommand[]
): TerrainCommand[] {
  const latest = new Map<string, EncodedTile<TName>>();
  for (const command of commands) {
    if (tileCommands.handles(command)) {
      for (const tile of command.tiles) {
        latest.set(patchedTileKey(tile), tile);
      }
    }
  }

  return [...tileCommands.batches([...latest.values()])];
}
