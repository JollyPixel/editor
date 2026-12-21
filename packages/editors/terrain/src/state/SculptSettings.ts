// Import Third-party Dependencies
import {
  CHUNK_TIERS,
  FALLOFF_CURVES,
  HEIGHT_RANGE,
  HOLE_MODES,
  type ChunkTier,
  type FalloffCurve,
  type HoleMode
} from "@jolly-pixel/terrain.renderer";
import {
  MemoryStorageAdapter,
  type StorageAdapter
} from "@jolly-pixel/ui";
import { Emitter } from "@openally/emitt";
import {
  clamp,
  parseJsonObject
} from "@jolly-pixel/utils";

// Import Internal Dependencies
import {
  CHUNK_MODES,
  type ChunkMode
} from "../features/chunks/model/ChunkDrag.ts";

// CONSTANTS
const kStorageKey = "terrain:sculpt";

export const BRUSH_SIZE = Object.freeze({ min: 0.5, max: 128 });
export const BRUSH_SPACING = Object.freeze({ min: 0.05, max: 1 });
export const FLATTEN_TARGETS = ["press", "fixed"] as const;
export const TERRACE_STEP = Object.freeze({ min: 0.25, max: 256 });
export const SCULPT_TOOLS = ["raise", "smooth", "flatten", "terrace"] as const;
export const BRUSH_TOOLS = Object.freeze([...SCULPT_TOOLS, "ramp", "paint", "holes", "chunks"] as const);
export const STRENGTH_OPTIONS: Readonly<Record<BrushTool, StrengthOption | null>> = Object.freeze({
  raise: "strength",
  smooth: "strength",
  flatten: "strength",
  terrace: "strength",
  ramp: "strength",
  paint: "paintStrength",
  holes: null,
  chunks: null
});

export type FlattenTarget = typeof FLATTEN_TARGETS[number];
export type SculptTool = typeof SCULPT_TOOLS[number];
export type BrushTool = typeof BRUSH_TOOLS[number];
export type StrengthOption = "strength" | "paintStrength";

export interface SculptOptions {
  tool: BrushTool;
  size: number;
  strength: number;
  paintStrength: number;
  falloff: FalloffCurve;
  spacing: number;
  flattenTarget: FlattenTarget;
  flattenHeight: number;
  terraceStep: number;
  terraceSharpness: number;
  holeMode: HoleMode;
  chunkMode: ChunkMode;
  chunkTier: ChunkTier;
}

type NumericOption = {
  [TKey in keyof SculptOptions]: SculptOptions[TKey] extends number ? TKey : never;
}[keyof SculptOptions];

export type SculptSettingsEvents = {
  change: (options: Readonly<SculptOptions>) => void;
};

const kDefaultOptions: Readonly<SculptOptions> = Object.freeze({
  tool: "raise",
  size: 8,
  strength: 0.25,
  paintStrength: 0.5,
  falloff: "smooth",
  spacing: 0.25,
  flattenTarget: "press",
  flattenHeight: 0,
  terraceStep: 2,
  terraceSharpness: 0.5,
  holeMode: "cut",
  chunkMode: "add",
  chunkTier: 2
});

export class SculptSettings extends Emitter<SculptSettingsEvents> {
  static parse(
    raw: string | null
  ): Readonly<SculptOptions> {
    const stored: Partial<Record<keyof SculptOptions, unknown>> =
      parseJsonObject(raw);
    function number(key: NumericOption): number {
      const value = stored[key];

      return typeof value === "number" && Number.isFinite(value) ? value : kDefaultOptions[key];
    }
    function choice<TKey extends keyof SculptOptions>(
      key: TKey,
      values: readonly SculptOptions[TKey][]
    ): SculptOptions[TKey] {
      return values.find((known) => known === stored[key]) ?? kDefaultOptions[key];
    }

    return Object.freeze({
      tool: choice("tool", BRUSH_TOOLS),
      size: clamp(number("size"), BRUSH_SIZE.min, BRUSH_SIZE.max),
      strength: clamp(number("strength"), 0, 1),
      paintStrength: clamp(number("paintStrength"), 0, 1),
      falloff: choice("falloff", FALLOFF_CURVES),
      spacing: clamp(number("spacing"), BRUSH_SPACING.min, BRUSH_SPACING.max),
      flattenTarget: choice("flattenTarget", FLATTEN_TARGETS),
      flattenHeight: HEIGHT_RANGE.clamp(number("flattenHeight")),
      terraceStep: clamp(number("terraceStep"), TERRACE_STEP.min, TERRACE_STEP.max),
      terraceSharpness: clamp(number("terraceSharpness"), 0, 1),
      holeMode: choice("holeMode", HOLE_MODES),
      chunkMode: choice("chunkMode", CHUNK_MODES),
      chunkTier: choice("chunkTier", CHUNK_TIERS)
    });
  }

  #storage: StorageAdapter;
  #options: Readonly<SculptOptions>;

  constructor(
    storage: StorageAdapter = new MemoryStorageAdapter()
  ) {
    super();

    this.#storage = storage;
    this.#options = SculptSettings.parse(storage.get(kStorageKey));
  }

  get options(): Readonly<SculptOptions> {
    return this.#options;
  }

  update(
    changes: Partial<SculptOptions>
  ): void {
    if (this.#change(changes)) {
      this.#storage.set(kStorageKey, JSON.stringify(this.#options));
    }
  }

  preview(
    changes: Partial<SculptOptions>
  ): void {
    this.#change(changes);
  }

  #change(
    changes: Partial<SculptOptions>
  ): boolean {
    const next = SculptSettings.parse(JSON.stringify({ ...this.#options, ...changes }));
    const serialized = JSON.stringify(next);
    if (serialized === JSON.stringify(this.#options)) {
      return false;
    }

    this.#options = next;
    this.emit("change", next);

    return true;
  }
}
