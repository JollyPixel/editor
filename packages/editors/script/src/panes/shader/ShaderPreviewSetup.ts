// Import Third-party Dependencies
import type { CameraPose, MeshGeometryKind } from "@jolly-pixel/backend.three";
import type { Transform } from "@jolly-pixel/ecs";
import { parseJsonObject } from "@jolly-pixel/utils";
import { z } from "zod";

export const PREVIEW_GEOMETRIES = [
  "sphere",
  "box",
  "plane",
  "torus",
  "cylinder",
  "capsule"
] as const satisfies readonly MeshGeometryKind[];
export const PREVIEW_SIZES = [1, 2, 4, 8, 16] as const;

export type PreviewGeometry = typeof PREVIEW_GEOMETRIES[number];
export type PreviewSize = typeof PREVIEW_SIZES[number];

export interface PreviewPlane {
  readonly widthSegments: number;
  readonly heightSegments: number;
  readonly upright: boolean;
}

export interface ShaderPreviewSetupOptions {
  plane?: PreviewPlane;
  geometry: PreviewGeometry;
  size: PreviewSize;
}

// CONSTANTS
export const MAX_PLANE_SEGMENTS = 512;
const kSegments = z.int().min(1).max(MAX_PLANE_SEGMENTS);
const kPlaneSchema = z.object({
  widthSegments: kSegments,
  heightSegments: kSegments,
  upright: z.boolean()
}).readonly();
const kDefaultPlane = kPlaneSchema.parse({
  widthSegments: 1,
  heightSegments: 1,
  upright: false
});
const kSetupSchema = z.object({
  geometry: z.enum(PREVIEW_GEOMETRIES),
  size: z.literal(PREVIEW_SIZES),
  plane: kPlaneSchema.optional()
});

export class ShaderPreviewSetup {
  static readonly default = new ShaderPreviewSetup({
    geometry: "sphere",
    size: 1
  });

  static parse(
    text: string | null
  ): ShaderPreviewSetup {
    const result = kSetupSchema.safeParse(parseJsonObject(text));

    return result.success ?
      new ShaderPreviewSetup(result.data) :
      ShaderPreviewSetup.default;
  }

  readonly plane: PreviewPlane;
  readonly geometry: PreviewGeometry;
  readonly size: PreviewSize;

  constructor(
    options: ShaderPreviewSetupOptions
  ) {
    this.plane = options.plane === undefined ? kDefaultPlane : kPlaneSchema.parse(options.plane);
    this.geometry = options.geometry;
    this.size = options.size;
    Object.freeze(this);
  }

  reshape(
    geometry: PreviewGeometry
  ): ShaderPreviewSetup {
    return new ShaderPreviewSetup({
      ...this,
      geometry
    });
  }

  rescale(
    size: PreviewSize
  ): ShaderPreviewSetup {
    return new ShaderPreviewSetup({
      ...this,
      size
    });
  }

  configurePlane(
    plane: PreviewPlane
  ): ShaderPreviewSetup {
    return new ShaderPreviewSetup({
      ...this,
      plane
    });
  }

  cameraPose(
    transform: Transform,
    previousSize: number
  ): CameraPose {
    const { position, orientation } = transform.local;
    const ratio = this.size / previousSize;

    return {
      position: {
        x: position.x * ratio,
        y: position.y * ratio,
        z: position.z * ratio
      },
      quaternion: { ...orientation }
    };
  }

  equals(
    other: ShaderPreviewSetup
  ): boolean {
    return this.geometry === other.geometry &&
      this.size === other.size &&
      this.plane.widthSegments === other.plane.widthSegments &&
      this.plane.heightSegments === other.plane.heightSegments &&
      this.plane.upright === other.plane.upright;
  }

  toJSON(): ShaderPreviewSetupOptions {
    return {
      geometry: this.geometry,
      size: this.size,
      plane: this.plane
    };
  }
}
