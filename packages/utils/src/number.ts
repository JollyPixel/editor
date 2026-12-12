// CONSTANTS
const kByteStep = 1024;
const kByteUnits: readonly string[] = ["B", "KiB", "MiB", "GiB", "TiB"];
const kDefaultDecimals = 1;
const kCountFormat = new Intl.NumberFormat("en-US");
const kMillisecondsPerSecond = 1000;
const kSecondsPerMinute = 60;

export function clamp(
  value: number,
  min: number,
  max: number
): number {
  return Math.min(Math.max(value, min), max);
}

export function wrap(
  value: number,
  length: number
): number {
  return ((value % length) + length) % length;
}

export function roundTo(
  value: number,
  decimals: number
): number {
  const scale = 10 ** decimals;

  const rounded = Math.round(Math.abs(value) * scale) / scale;

  return (Math.sign(value) * rounded) + 0;
}

export function formatBytes(
  bytes: number
): string {
  let scaled = bytes;
  let unit = 0;
  while (Math.abs(scaled) >= kByteStep && unit < kByteUnits.length - 1) {
    scaled /= kByteStep;
    unit++;
  }

  return unit === 0 ?
    `${Math.round(scaled)} B` :
    `${Number(scaled.toFixed(1))} ${kByteUnits[unit]}`;
}

export function formatCount(
  value: number,
  singular?: string,
  plural = `${singular}s`
): string {
  const count = Math.round(value);
  const text = kCountFormat.format(count);
  if (singular === undefined) {
    return text;
  }

  return `${text} ${count === 1 ? singular : plural}`;
}

export function formatInteger(
  value: number
): string {
  return String(Math.round(value));
}

export function formatDecimal(
  value: number,
  decimals = kDefaultDecimals
): string {
  return value.toFixed(decimals);
}

export function formatMilliseconds(
  value: number
): string {
  return `${formatDecimal(value)} ms`;
}

export function formatPercent(
  value: number
): string {
  return `${formatDecimal(value)} %`;
}

export function formatClock(
  milliseconds: number
): string {
  const seconds = Math.max(0, Math.floor(milliseconds / kMillisecondsPerSecond));
  const minutes = Math.floor(seconds / kSecondsPerMinute);

  return `${minutes}:${String(seconds % kSecondsPerMinute).padStart(2, "0")}`;
}
