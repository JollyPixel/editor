// Import Third-party Dependencies
import {
  DEFAULT_WALKABLE_SLOPE,
  LodRanges,
  MAX_WALKABLE_SLOPE,
  TERRAIN_OVERLAYS,
  type TerrainOverlay
} from "@jolly-pixel/terrain.renderer";
import {
  MemoryStorageAdapter,
  type StorageAdapter
} from "@jolly-pixel/ui";
import { Emitter } from "@openally/emitt";
import { clamp, parseJsonObject } from "@jolly-pixel/utils";

// CONSTANTS
const kStorageKey = "terrain:view";

export interface NumberBounds {
  readonly min: number;
  readonly max: number;
}

export const LOD_DISTANCE_RANGE: NumberBounds = Object.freeze({ min: 64, max: 400 });
const kWalkableSlopeRange: NumberBounds = Object.freeze({ min: 0, max: MAX_WALKABLE_SLOPE });

export interface OverlayOptions {
  overlay: TerrainOverlay;
  walkableSlope: number;
  lodDistance: number;
  wireframe: boolean;
}

export type OverlaySettingsEvents = {
  change: (options: Readonly<OverlayOptions>) => void;
};

const kDefaultOptions: Readonly<OverlayOptions> = Object.freeze({
  overlay: "none",
  walkableSlope: DEFAULT_WALKABLE_SLOPE,
  lodDistance: 80,
  wireframe: false
});

export class OverlaySettings extends Emitter<OverlaySettingsEvents> {
  static parse(
    raw: string | null
  ): Readonly<OverlayOptions> {
    const stored: Partial<Record<keyof OverlayOptions, unknown>> =
      parseJsonObject(raw);

    return Object.freeze({
      overlay: TERRAIN_OVERLAYS.find((known) => known === stored.overlay) ?? kDefaultOptions.overlay,
      walkableSlope: clampedNumber(stored.walkableSlope, kWalkableSlopeRange, "walkableSlope"),
      lodDistance: clampedNumber(stored.lodDistance, LOD_DISTANCE_RANGE, "lodDistance"),
      wireframe: typeof stored.wireframe === "boolean" ? stored.wireframe : kDefaultOptions.wireframe
    });
  }

  static lodRanges(
    options: Readonly<OverlayOptions>
  ): LodRanges {
    return new LodRanges({ leafRange: options.lodDistance });
  }

  #storage: StorageAdapter;
  #options: Readonly<OverlayOptions>;

  constructor(
    storage: StorageAdapter = new MemoryStorageAdapter()
  ) {
    super();

    this.#storage = storage;
    this.#options = OverlaySettings.parse(storage.get(kStorageKey));
  }

  get options(): Readonly<OverlayOptions> {
    return this.#options;
  }

  update(
    changes: Partial<OverlayOptions>
  ): void {
    const next = OverlaySettings.parse(JSON.stringify({ ...this.#options, ...changes }));
    const serialized = JSON.stringify(next);
    if (serialized === JSON.stringify(this.#options)) {
      return;
    }

    this.#options = next;
    this.#storage.set(kStorageKey, serialized);
    this.emit("change", next);
  }
}

function clampedNumber(
  value: unknown,
  bounds: NumberBounds,
  key: Exclude<keyof OverlayOptions, "overlay" | "wireframe">
): number {
  return typeof value === "number" && Number.isFinite(value) ?
    clamp(value, bounds.min, bounds.max) :
    kDefaultOptions[key];
}
