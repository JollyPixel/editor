// CONSTANTS
const kTurn = 360;
const kHueKeyDirections = new Map<string, number>([
  ["ArrowRight", 1],
  ["ArrowUp", 1],
  ["ArrowLeft", -1],
  ["ArrowDown", -1]
]);

export function wrapHue(
  key: string,
  hue: number,
  step: number
): number | null {
  const direction = kHueKeyDirections.get(key);
  if (direction === undefined) {
    return null;
  }

  const next = hue + (step * direction);
  if (next > kTurn) {
    return (next - kTurn) % kTurn;
  }
  if (next < 0) {
    return next + kTurn;
  }

  return null;
}
