// Import Third-party Dependencies
import type {
  ChunkCoord,
  TerrainModel,
  TerrainModelReader,
  TerrainReader
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import type { ChunkPart } from "../ChunkPart.ts";
import type { TerrainImage } from "../TerrainImage.ts";
import type {
  TerrainCommand,
  TerrainCommandAction,
  TerrainCommandFor
} from "../types.ts";
import type { TerrainWrite } from "./TerrainWrite.ts";

export type ChunkFilter = (coord: ChunkCoord) => boolean;

export interface TerrainCommandSpec<TCommand extends TerrainCommand> {
  readonly label: string;

  accepts(model: TerrainModelReader, command: TCommand): boolean;
  apply(
    model: TerrainModel,
    command: TCommand,
    loads: ChunkFilter
  ): void;
  image(model: TerrainModelReader, command: TCommand): Partial<TerrainImage>;
  invert(model: TerrainModelReader, command: TCommand): TerrainCommand[];
  writes(command: TCommand): TerrainWrite[];
  parts?(command: TCommand): ChunkPart[];
  outside?(command: TCommand, terrain: TerrainReader): TerrainCommand | null;
}

export type TerrainCommandSpecs<TAction extends TerrainCommandAction = TerrainCommandAction> = {
  readonly [TKey in TAction]: TerrainCommandSpec<TerrainCommandFor<TKey>>;
};
