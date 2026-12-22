// Import Third-party Dependencies
import { wrap } from "@jolly-pixel/utils";

// Import Internal Dependencies
import type {
  AreaRect,
  PointerPosition
} from "./area.ts";

// CONSTANTS
const kTurn = 360;
const kRadians = Math.PI / 180;

export const DISCRETE_HUE_STEP = 30;
export const DISCRETE_SATURATION_STEPS = 4;

export class HueSaturation {
  static at(
    x: number,
    y: number
  ): HueSaturation {
    const angle = Math.atan2(x, -y) / kRadians;

    return new HueSaturation(
      wrap(angle, kTurn),
      Math.min(Math.hypot(x, y), 1)
    );
  }

  static fromPointer(
    pointer: PointerPosition,
    rect: AreaRect
  ): HueSaturation {
    const radius = Math.min(rect.width, rect.height) / 2;
    const dx = pointer.x - (rect.left + (rect.width / 2));
    const dy = pointer.y - (rect.top + (rect.height / 2));

    return HueSaturation.at(dx / radius, dy / radius);
  }

  readonly h: number;
  readonly s: number;

  constructor(
    h: number,
    s: number
  ) {
    this.h = h;
    this.s = s;
  }

  get position(): PointerPosition {
    const angle = this.h * kRadians;

    return {
      x: 0.5 + (Math.sin(angle) * this.s / 2),
      y: 0.5 - (Math.cos(angle) * this.s / 2)
    };
  }

  snapped(): HueSaturation {
    const sector = Math.round(this.h / DISCRETE_HUE_STEP) * DISCRETE_HUE_STEP;

    return new HueSaturation(
      sector % kTurn,
      Math.round(this.s * DISCRETE_SATURATION_STEPS) / DISCRETE_SATURATION_STEPS
    );
  }
}
