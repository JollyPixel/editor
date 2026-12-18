// CONSTANTS
export const CHUNK_SIZES: readonly number[] = Array.from(
  { length: 11 },
  (_, exponent) => 2 ** exponent
);
const kLargestChunkSize = Math.max(...CHUNK_SIZES);

export function isChunkSize(
  value: unknown
): value is number {
  return typeof value === "number" && CHUNK_SIZES.includes(value);
}

export function assertPowerOfTwoChunkSize(
  value: number,
  origin: string
): void {
  if (!isChunkSize(value)) {
    throw new RangeError(
      `${origin}: chunkSize must be a power of two up to ${kLargestChunkSize}, received ${value}.`
    );
  }
}
