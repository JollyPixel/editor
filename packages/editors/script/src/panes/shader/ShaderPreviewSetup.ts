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

export interface ShaderPreviewSetupOptions {
  geometry: PreviewGeometry;
  size: PreviewSize;
}

// CONSTANTS
const kSetupSchema = z.object({
  geometry: z.enum(PREVIEW_GEOMETRIES),
  size: z.literal(PREVIEW_SIZES)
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

  readonly geometry: PreviewGeometry;
  readonly size: PreviewSize;

  constructor(
    options: ShaderPreviewSetupOptions
  ) {
    this.geometry = options.geometry;
    this.size = options.size;
    Object.freeze(this);
  }

  reshape(
    geometry: PreviewGeometry
  ): ShaderPreviewSetup {
    return new ShaderPreviewSetup({
      geometry,
      size: this.size
    });
  }

  rescale(
    size: PreviewSize
  ): ShaderPreviewSetup {
    return new ShaderPreviewSetup({
      geometry: this.geometry,
      size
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
    return this.geometry === other.geometry && this.size === other.size;
  }

  toJSON(): ShaderPreviewSetupOptions {
    return {
      geometry: this.geometry,
      size: this.size
    };
  }
}
