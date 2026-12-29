// Import Third-party Dependencies
import type { MeshSurfaceSettings } from "@jolly-pixel/backend.three";
import {
  FormRows,
  type ChoiceOption,
  type FormRow
} from "@jolly-pixel/asset.scene/contract";

// CONSTANTS
export const UNIT_RANGE = { min: 0, max: 1, step: 0.01 } as const;
export const SIZE_RANGE = { min: 0, step: 0.1 } as const;
export const SEGMENT_RANGE = { min: 1, step: 1 } as const;

const kSurface = new FormRows<MeshSurfaceSettings>();

export const SHADOW_ROWS: readonly FormRow<MeshSurfaceSettings>[] = [
  kSurface.boolean(["castShadow"], "Cast shadow"),
  kSurface.boolean(["receiveShadow"], "Receive shadow")
];
export const SURFACE_ROWS: readonly FormRow<MeshSurfaceSettings>[] = [
  kSurface.number(["material", "roughness"], "Roughness", UNIT_RANGE),
  kSurface.number(["material", "metalness"], "Metalness", UNIT_RANGE),
  kSurface.color(["material", "emissive"], "Emissive"),
  kSurface.number(["material", "emissiveIntensity"], "Emissive intensity", SIZE_RANGE),
  kSurface.number(["material", "opacity"], "Opacity", UNIT_RANGE),
  kSurface.boolean(["material", "flatShading"], "Flat shading"),
  ...SHADOW_ROWS
];

export function choiceOptions(
  labels: Readonly<Record<string, string>>
): readonly ChoiceOption[] {
  return Object.entries(labels).map(([value, label]) => {
    return {
      value,
      label
    };
  });
}
