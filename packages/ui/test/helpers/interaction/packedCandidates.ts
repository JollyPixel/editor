// Import Internal Dependencies
import type { DropCandidate } from "../../../src/interaction/drag/dropIndex.ts";

export function packCandidates(
  origin: number,
  sizes: readonly number[],
  gaps: readonly number[]
): DropCandidate[] {
  let start = origin;

  return sizes.map((size, index) => {
    const candidate = {
      start,
      size
    };
    start += size + gaps[index % gaps.length];

    return candidate;
  });
}
