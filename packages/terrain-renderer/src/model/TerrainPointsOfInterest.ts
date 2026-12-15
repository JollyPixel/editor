// Import Internal Dependencies
import { InvalidTerrainEntryError } from "./errors/InvalidTerrainEntryError.ts";

// CONSTANTS
export const MAX_POINTS_OF_INTEREST = 64;
export const POI_LOD_BIAS = { min: 1, max: 8 } as const;
export const POI_MIN_LEVEL = { min: 0, max: 5 } as const;
export const POI_PRIORITY = { min: 0, max: 9 } as const;

export interface PointOfInterestChunk {
  x: number;
  z: number;
}

export interface PointOfInterestProperties {
  name: string;
  lodBias: number;
  minLevel: number;
  priority: number;
  chunks: PointOfInterestChunk[];
}

export interface PointOfInterestData extends PointOfInterestProperties {
  id: string;
}

export type PointOfInterestField = keyof PointOfInterestProperties;
export type PointOfInterestChanges = Partial<PointOfInterestProperties>;

// CONSTANTS
export const DEFAULT_POI_PROPERTIES: Readonly<PointOfInterestProperties> = Object.freeze({
  name: "Point of interest",
  lodBias: 2,
  minLevel: 3,
  priority: 0,
  chunks: []
});
export const POI_FIELDS = Object.freeze(
  Object.keys(DEFAULT_POI_PROPERTIES) as PointOfInterestField[]
);

export interface TerrainPointsOfInterestReader {
  readonly size: number;

  pointOfInterest(id: string): PointOfInterestData | undefined;
  pointsOfInterest(): PointOfInterestData[];
}

export class TerrainPointsOfInterest implements TerrainPointsOfInterestReader {
  #points = new Map<string, PointOfInterestData>();

  get size(): number {
    return this.#points.size;
  }

  pointOfInterest(
    id: string
  ): PointOfInterestData | undefined {
    const point = this.#points.get(id);

    return point === undefined ? undefined : copyPointOfInterest(point);
  }

  pointsOfInterest(): PointOfInterestData[] {
    return Array.from(this.#points.values(), copyPointOfInterest);
  }

  add(
    point: PointOfInterestData
  ): void {
    if (this.#points.has(point.id)) {
      throw new InvalidTerrainEntryError("point of interest", point.id, "is listed twice");
    }
    this.#points.set(point.id, copyPointOfInterest(point));
  }

  update(
    id: string,
    changes: PointOfInterestChanges
  ): void {
    const point = this.#points.get(id);
    if (point === undefined) {
      throw new RangeError(`Terrain has no point of interest "${id}".`);
    }

    const updated = { ...point };
    for (const field of changedPoiFields(changes)) {
      Object.assign(updated, { [field]: changes[field] });
    }
    this.#points.set(id, copyPointOfInterest(updated));
  }

  remove(
    id: string
  ): void {
    this.#points.delete(id);
  }

  clear(): void {
    this.#points.clear();
  }

  load(
    points: Iterable<PointOfInterestData>
  ): void {
    this.clear();
    for (const point of points) {
      this.add(point);
    }
  }
}

export function changedPoiFields(
  changes: PointOfInterestChanges
): PointOfInterestField[] {
  return POI_FIELDS.filter((field) => changes[field] !== undefined);
}

function copyPointOfInterest(
  point: PointOfInterestData
): PointOfInterestData {
  return {
    ...point,
    chunks: point.chunks.map(({ x, z }) => {
      return { x, z };
    })
  };
}
