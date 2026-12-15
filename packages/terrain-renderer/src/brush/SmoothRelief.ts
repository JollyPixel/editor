// Import Internal Dependencies
import { pointHeight } from "../terrain/sampling/pointHeight.ts";
import type {
  GroundSample,
  Relief
} from "./Relief.ts";

// CONSTANTS
const kSmoothKernel = [
  [1, 2, 1],
  [2, 4, 2],
  [1, 2, 1]
];

export class SmoothRelief implements Relief {
  delta(
    { terrain, x, z, spacing, height }: GroundSample
  ): number {
    let sum = 0;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        sum += kSmoothKernel[dz + 1][dx + 1] * pointHeight(terrain, x + dx * spacing, z + dz * spacing);
      }
    }

    return sum / 16 - height;
  }
}
