export interface HeightRange {
  readonly min: number;
  readonly max: number;
}

export function measureRange(
  heights: Iterable<number>
): HeightRange {
  let min = Infinity;
  let max = -Infinity;
  for (const height of heights) {
    min = Math.min(min, height);
    max = Math.max(max, height);
  }

  return { min, max };
}

export function mergeRanges(
  ranges: Iterable<HeightRange | null | undefined>
): HeightRange | null {
  let min = Infinity;
  let max = -Infinity;
  let any = false;
  for (const range of ranges) {
    if (range !== null && range !== undefined) {
      any = true;
      min = Math.min(min, range.min);
      max = Math.max(max, range.max);
    }
  }

  return any ? { min, max } : null;
}
