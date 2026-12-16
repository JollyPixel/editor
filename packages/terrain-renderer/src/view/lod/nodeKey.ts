// CONSTANTS
const kCoordinateSpan = 2 ** 21;
const kCoordinateOffset = kCoordinateSpan / 2;
const kSizeSpan = 16;
const kLevelSpan = 8;

export type NodeKey = number;

export function nodeKey(
  x: number,
  z: number,
  size: number,
  level = 0
): NodeKey {
  const position = (x + kCoordinateOffset) * kCoordinateSpan + z + kCoordinateOffset;

  return (position * kSizeSpan + Math.log2(size)) * kLevelSpan + level;
}

export function pointKey(
  x: number,
  z: number
): NodeKey {
  return nodeKey(x, z, 1);
}
