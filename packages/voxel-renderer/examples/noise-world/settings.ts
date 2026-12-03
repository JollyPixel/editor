interface IntBounds {
  default: number;
  min: number;
  max: number;
}

// CONSTANTS
export const MAX_SEED = 0x7FFFFFFF;

const kSizeBounds: IntBounds = {
  default: 512,
  min: 256,
  max: 5120
};
const kChunkBounds: IntBounds = {
  default: 32,
  min: 16,
  max: 256
};
const kSeedBounds: IntBounds = {
  default: 1337,
  min: 0,
  max: MAX_SEED
};
const kViewBounds: IntBounds = {
  default: 8,
  min: 0,
  max: 24
};
const kFarBounds: IntBounds = {
  default: 14,
  min: 0,
  max: 40
};
export const DEFAULT_COARSE_DISTANCES: readonly number[] = [8, 16];
const kMaxWorkers = 32;
const kSmallWorldSize = 512;

export class WorldSettings {
  readonly size: number;
  readonly chunkSize: number;
  readonly seed: number;
  readonly workers: number;
  readonly viewDistance: number;
  readonly farDistance: number;
  readonly coarseDistances: readonly number[];
  readonly flight: boolean;
  readonly traa: boolean;
  readonly shadows: boolean;
  readonly nearestTiles: boolean;
  readonly blendedWater: boolean;

  constructor(
    params: URLSearchParams
  ) {
    this.size = readInt(params, "size", kSizeBounds);
    this.chunkSize = readInt(params, "chunk", kChunkBounds);
    this.seed = readInt(params, "seed", kSeedBounds);
    this.workers = readInt(params, "workers", {
      default: defaultWorkerCount(this.size),
      min: 0,
      max: kMaxWorkers
    });
    this.viewDistance = readInt(params, "view", kViewBounds);
    this.farDistance = readInt(params, "far", kFarBounds);
    this.coarseDistances = readDistances(params, "coarse");
    this.flight = readFlag(params, "flight", false);
    this.traa = readFlag(params, "traa", true);
    this.shadows = readFlag(params, "shadows", true);
    this.nearestTiles = params.get("minification") === "nearest";
    this.blendedWater = params.get("water") === "blend";
  }
}

function readFlag(
  params: URLSearchParams,
  key: string,
  fallback: boolean
): boolean {
  const value = params.get(key);
  if (value === null) {
    return fallback;
  }

  return value !== "0" && value !== "false";
}

function readDistances(
  params: URLSearchParams,
  key: string
): readonly number[] {
  const value = params.get(key);
  if (value === null) {
    return DEFAULT_COARSE_DISTANCES;
  }

  const distances: number[] = [];
  for (const part of value.split(",")) {
    const distance = Number.parseInt(part, 10);
    if (distance > (distances.at(-1) ?? 0)) {
      distances.push(distance);
    }
  }

  return distances;
}

function defaultWorkerCount(
  size: number
): number {
  const workers = size <= kSmallWorldSize ? 2 : 4;
  const spareCores = Math.max(1, navigator.hardwareConcurrency - 1);

  return Math.min(workers, spareCores);
}

function readInt(
  params: URLSearchParams,
  key: string,
  bounds: IntBounds
): number {
  const value = Number.parseInt(params.get(key) ?? "", 10);
  if (Number.isNaN(value)) {
    return bounds.default;
  }

  return Math.min(bounds.max, Math.max(bounds.min, value));
}
