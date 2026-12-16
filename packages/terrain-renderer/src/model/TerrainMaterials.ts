// Import Internal Dependencies
import { InvalidTerrainEntryError } from "./errors/InvalidTerrainEntryError.ts";

// CONSTANTS
export const MAX_TERRAIN_MATERIALS = 32;
export const MATERIAL_SLOT_COUNT = 256;
export const MATERIAL_MAPS = ["albedo", "normal", "orm", "height"] as const;
export const MATERIAL_TECHNIQUES = ["stochastic", "heightBlend"] as const;
export const TERRAIN_TEXTURE_SIZES = [512, 1024, 2048] as const;
export const DEFAULT_MATERIAL_TEXTURE_SIZE = 1024;
export const CLIFF_ANGLE_RANGE = Object.freeze({ min: 20, max: 85 });

export type MaterialMap = typeof MATERIAL_MAPS[number];
export type MaterialTechnique = typeof MATERIAL_TECHNIQUES[number];
export type TerrainTextureSize = typeof TERRAIN_TEXTURE_SIZES[number];

export interface MaterialSurface {
  /**
   * Metres per repeat of the material's maps.
   */
  tiling: number;
  /**
   * Samples each repeat with a random offset, so the tiling does not show.
   */
  stochastic?: boolean;
  /**
   * Blends with the other materials along the height map.
   */
  heightBlend?: boolean;
}

export interface TerrainMaterialMap {
  id: string;
  kind: string;
}

export interface TerrainMaterialProperties extends
  Required<MaterialSurface>,
  Record<MaterialMap, TerrainMaterialMap | null> {
  name: string;
  displacementScale: number;
}

export interface TerrainMaterialData extends TerrainMaterialProperties {
  id: string;
  slot: number;
}

export interface TerrainCliff {
  material: string | null;
  angle: number;
}

export type TerrainMaterialField = keyof TerrainMaterialProperties;
export type TerrainMaterialChanges = Partial<TerrainMaterialProperties>;

// CONSTANTS
export const DEFAULT_MATERIAL_PROPERTIES: Readonly<TerrainMaterialProperties> = Object.freeze({
  name: "Material",
  albedo: null,
  normal: null,
  orm: null,
  height: null,
  tiling: 4,
  stochastic: false,
  heightBlend: false,
  displacementScale: 0
});
export const GROUND_MATERIAL: Readonly<TerrainMaterialData> = Object.freeze({
  ...DEFAULT_MATERIAL_PROPERTIES,
  id: "ground",
  slot: 0,
  name: "Ground"
});
export const TERRAIN_MATERIAL_FIELDS = Object.freeze(
  Object.keys(DEFAULT_MATERIAL_PROPERTIES) as TerrainMaterialField[]
);
export const DEFAULT_TERRAIN_CLIFF: Readonly<TerrainCliff> = Object.freeze({
  material: null,
  angle: 50
});

export interface TerrainMaterialsReader {
  readonly size: number;
  readonly textureSize: TerrainTextureSize;
  readonly cliff: TerrainCliff;

  material(id: string): TerrainMaterialData | undefined;
  materials(): TerrainMaterialData[];
  materialAt(slot: number): TerrainMaterialData | undefined;
  freeSlot(): number | null;
}

export class TerrainMaterials implements TerrainMaterialsReader {
  textureSize: TerrainTextureSize = DEFAULT_MATERIAL_TEXTURE_SIZE;

  #materials = new Map<string, TerrainMaterialData>();
  #cliff: TerrainCliff = { ...DEFAULT_TERRAIN_CLIFF };

  get size(): number {
    return this.#materials.size;
  }

  get cliff(): TerrainCliff {
    return { ...this.#cliff };
  }

  set cliff(
    cliff: Readonly<TerrainCliff>
  ) {
    if (!isCliffAngle(cliff.angle)) {
      const { min, max } = CLIFF_ANGLE_RANGE;
      throw new RangeError(`Cliff angle must be between ${min}° and ${max}°, got ${cliff.angle}.`);
    }
    this.#cliff = { material: cliff.material, angle: cliff.angle };
  }

  material(
    id: string
  ): TerrainMaterialData | undefined {
    const material = this.#materials.get(id);

    return material === undefined ? undefined : copyMaterial(material);
  }

  materials(): TerrainMaterialData[] {
    return [...this.#materials.values()]
      .sort((left, right) => left.slot - right.slot)
      .map(copyMaterial);
  }

  materialAt(
    slot: number
  ): TerrainMaterialData | undefined {
    for (const material of this.#materials.values()) {
      if (material.slot === slot) {
        return copyMaterial(material);
      }
    }

    return undefined;
  }

  freeSlot(): number | null {
    if (this.#materials.size >= MAX_TERRAIN_MATERIALS) {
      return null;
    }

    const taken = new Set(Array.from(this.#materials.values(), ({ slot }) => slot));
    for (let slot = 0; slot < MATERIAL_SLOT_COUNT; slot++) {
      if (!taken.has(slot)) {
        return slot;
      }
    }

    return null;
  }

  add(
    material: TerrainMaterialData
  ): void {
    if (this.#materials.has(material.id)) {
      throw new InvalidTerrainEntryError("material", material.id, "is listed twice");
    }
    if (this.materialAt(material.slot) !== undefined) {
      throw new InvalidTerrainEntryError("material", material.id, `takes the used slot ${material.slot}`);
    }
    this.#materials.set(material.id, copyMaterial(material));
  }

  update(
    id: string,
    changes: TerrainMaterialChanges
  ): void {
    const material = this.#materials.get(id);
    if (material === undefined) {
      throw new RangeError(`Terrain has no material "${id}".`);
    }

    const updated = { ...material };
    for (const field of changedMaterialFields(changes)) {
      Object.assign(updated, { [field]: changes[field] });
    }
    this.#materials.set(id, copyMaterial(updated));
  }

  remove(
    id: string
  ): void {
    this.#materials.delete(id);
  }

  clear(): void {
    this.#materials.clear();
    this.textureSize = DEFAULT_MATERIAL_TEXTURE_SIZE;
    this.#cliff = { ...DEFAULT_TERRAIN_CLIFF };
  }

  load(
    materials: Iterable<TerrainMaterialData>,
    textureSize: TerrainTextureSize,
    cliff: Readonly<TerrainCliff> = DEFAULT_TERRAIN_CLIFF
  ): void {
    this.clear();
    for (const material of materials) {
      this.add(material);
    }
    this.textureSize = textureSize;
    this.cliff = cliff;
  }
}

export function isCliffAngle(
  angle: number
): boolean {
  return angle >= CLIFF_ANGLE_RANGE.min && angle <= CLIFF_ANGLE_RANGE.max;
}

export function sameCliff(
  left: Readonly<TerrainCliff>,
  right: Readonly<TerrainCliff>
): boolean {
  return left.material === right.material && left.angle === right.angle;
}

export function changedMaterialFields(
  changes: TerrainMaterialChanges
): TerrainMaterialField[] {
  return TERRAIN_MATERIAL_FIELDS.filter((field) => changes[field] !== undefined);
}

function copyMaterial(
  material: TerrainMaterialData
): TerrainMaterialData {
  return {
    ...material,
    albedo: copyMap(material.albedo),
    normal: copyMap(material.normal),
    orm: copyMap(material.orm),
    height: copyMap(material.height)
  };
}

function copyMap<TMap extends object>(
  map: TMap | null
): TMap | null {
  return map === null ? null : { ...map };
}
