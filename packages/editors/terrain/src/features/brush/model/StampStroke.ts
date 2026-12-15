// Import Third-party Dependencies
import type {
  TerrainPreview,
  TerrainStroke
} from "@jolly-pixel/asset.terrain/client";
import type { OpenStep } from "@jolly-pixel/history";
import type {
  ChannelPatches,
  ChunkChannel,
  TerrainReader
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import {
  TERRAIN_HISTORY_SCOPE,
  type TerrainHistory
} from "../../../shared/terrainHistory.ts";
import type {
  SculptOptions,
  SculptSettings
} from "../../../state/SculptSettings.ts";
import type { BrushStroke } from "./BrushToolHandler.ts";
import { CommitCadence } from "./CommitCadence.ts";
import {
  StampSpacer,
  type GroundPoint
} from "./StampSpacer.ts";

export interface BrushStrokeOptions {
  preview: Pick<TerrainPreview, "beginStroke">;
  history: Pick<TerrainHistory, "open">;
  settings: Pick<SculptSettings, "options">;
}

export interface BrushStamp {
  readonly centre: GroundPoint;
  readonly options: Readonly<SculptOptions>;
  readonly elapsed: number;
  readonly stamps: number;
  readonly inverted: boolean;
}

export interface StampStrokeTool<TName extends ChunkChannel> {
  readonly channel: TName;
  readonly label: string;
  stamp(terrain: TerrainReader, stamp: BrushStamp): ChannelPatches[TName][];
}

export class StampStroke<TName extends ChunkChannel = ChunkChannel> implements BrushStroke {
  #settings: Pick<SculptSettings, "options">;
  #tool: StampStrokeTool<TName>;
  #preview: TerrainStroke<TName>;
  #step: OpenStep;
  #spacer: StampSpacer;
  #cadence = new CommitCadence();

  constructor(
    { preview, history, settings }: BrushStrokeOptions,
    tool: StampStrokeTool<TName>,
    start: GroundPoint
  ) {
    this.#settings = settings;
    this.#tool = tool;
    this.#preview = preview.beginStroke(tool.channel);
    this.#step = history.open(TERRAIN_HISTORY_SCOPE, tool.label);
    this.#spacer = new StampSpacer(start);
  }

  update(
    point: GroundPoint | null,
    elapsed: number,
    inverted = false
  ): void {
    if (point !== null) {
      const { options } = this.#settings;
      const moved = this.#spacer.moveTo(point, options.size * options.spacing);
      const centres = moved.length === 0 ? [point] : moved;
      for (const centre of centres) {
        const patches = this.#tool.stamp(this.#preview.terrain, {
          centre,
          options,
          elapsed,
          stamps: centres.length,
          inverted
        });
        this.#preview.write(patches);
        this.#cadence.touch(patches.map(({ tile }) => tile));
      }
    }
    this.#cadence.tick(elapsed);
    if (this.#cadence.due) {
      this.#preview.commit();
      this.#cadence.reset();
    }
  }

  end(): void {
    this.#preview.end();
    this.#cadence.reset();
    this.#step.commit();
  }
}
