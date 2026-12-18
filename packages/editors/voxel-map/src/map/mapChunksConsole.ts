// Import Third-party Dependencies
import type {
  CommandConsole,
  RegistrationHandle
} from "@jolly-pixel/console";
import type { VoxelWorld } from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import type { MapAccessSource } from "../access/MapAccess.ts";

// CONSTANTS
const kChunkSizes = ["8", "16", "32", "64"] as const;

export interface MapChunksConsoleContext {
  access: MapAccessSource;
  editorMap: {
    readonly world: VoxelWorld;
  };
}

export function mapChunksConsole(
  commands: CommandConsole,
  { access, editorMap }: MapChunksConsoleContext
): RegistrationHandle {
  const namespace = commands.registerNamespace("map", {
    description: "Open voxel map"
  });

  function describeChunks(): string {
    const { world } = editorMap;
    const count = world.layers().reduce(
      (total, layer) => total + layer.chunkCount,
      0
    );

    return `chunk size ${world.chunkSize}, ${count} ${count === 1 ? "chunk" : "chunks"}`;
  }

  namespace.registerCommand("rechunk", {
    description: "Regroup the voxels of the map into chunks of another size, " +
      "or show the current size",
    args: [
      {
        name: "size",
        type: "enum",
        enumValues: kChunkSizes
      }
    ],
    execute: ({ size }, ctx) => {
      const before = describeChunks();
      if (size === undefined) {
        ctx.print(before);

        return undefined;
      }
      if (!access.current.has("layers")) {
        ctx.error("You cannot change the layers of this map");

        return undefined;
      }

      const { world } = editorMap;
      const chunkSize = Number(size);
      if (!world.fitsChunkSize(chunkSize)) {
        ctx.error(`The map is too large for a chunk size of ${chunkSize}`);

        return undefined;
      }

      const previous = world.chunkSize;
      if (!world.rechunk(chunkSize)) {
        ctx.print(before);

        return undefined;
      }
      ctx.print(`${before} → ${describeChunks()}`);

      return () => {
        editorMap.world.rechunk(previous);
      };
    }
  });

  return namespace;
}
