// Import Internal Dependencies
import type { OverviewDetail } from "./OverviewMap.ts";

// CONSTANTS
const kPrecision = 10;
const kMaxAngle = 180;

export type EncodedOverviewDetail = [height: number, angle: number];

export function encodeOverviewDetail(
  detail: OverviewDetail | undefined
): { detail?: EncodedOverviewDetail; } {
  return detail === undefined ?
    {} :
    { detail: [roundedUp(detail.height), Math.min(kMaxAngle, roundedUp(detail.angle))] };
}

export function decodeOverviewDetail(
  encoded: readonly [number, number] | undefined
): OverviewDetail | undefined {
  return encoded === undefined ?
    undefined :
    { height: encoded[0], angle: encoded[1] };
}

function roundedUp(
  value: number
): number {
  return Math.ceil(value * kPrecision) / kPrecision;
}
