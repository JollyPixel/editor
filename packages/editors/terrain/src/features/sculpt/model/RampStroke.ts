// Import Third-party Dependencies
import {
  BrushShape,
  HeightStamp,
  Ramp,
  surfaceHeight,
  type RampEnd
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import { TERRAIN_HISTORY_SCOPE } from "../../../shared/terrainHistory.ts";
import type {
  BrushPress,
  BrushStroke,
  StrokeSegment
} from "../../brush/model/BrushToolHandler.ts";
import type { BrushStrokeOptions } from "../../brush/model/StampStroke.ts";
import type { GroundPoint } from "../../brush/model/StampSpacer.ts";

export class RampStroke implements BrushStroke {
  #options: BrushStrokeOptions;
  #from: RampEnd;
  #to: GroundPoint;
  #ended = false;

  constructor(
    options: BrushStrokeOptions,
    { point, height }: BrushPress
  ) {
    this.#options = options;
    this.#from = { ...point, height };
    this.#to = point;
  }

  get segment(): StrokeSegment | null {
    return this.#ended ? null : { from: this.#from, to: this.#to };
  }

  update(
    point: GroundPoint | null
  ): void {
    if (point !== null && !this.#ended) {
      this.#to = point;
    }
  }

  cancel(): void {
    this.#ended = true;
  }

  end(): void {
    if (this.#ended) {
      return;
    }

    this.#ended = true;
    const from = this.#from;
    const to = this.#to;
    if (from.x === to.x && from.z === to.z) {
      return;
    }

    const { preview, history, settings } = this.#options;
    const { size, strength, falloff } = settings.options;
    const step = history.open(TERRAIN_HISTORY_SCOPE, "Ramp");
    const stroke = preview.beginStroke("heights");
    const height = surfaceHeight(stroke.terrain, to.x, to.z) ?? from.height;
    const ramp = new Ramp(
      from,
      { ...to, height },
      new BrushShape({ radius: size, strength, falloff })
    );
    stroke.write(new HeightStamp(ramp, ramp).patches(stroke.terrain));
    stroke.end();
    step.commit();
  }
}
