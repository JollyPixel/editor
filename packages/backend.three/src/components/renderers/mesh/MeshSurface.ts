// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { mergeDefined } from "../../../utils/mergeDefined.ts";
import { toHexColor } from "../../../utils/toHexColor.ts";

export interface MeshMaterialOptions {
  /**
   * @default "#ffffff"
   */
  color?: THREE.ColorRepresentation;
  /**
   * In [0, 1].
   * @default 1
   */
  roughness?: number;
  /**
   * In [0, 1].
   * @default 0
   */
  metalness?: number;
  /**
   * @default "#000000"
   */
  emissive?: THREE.ColorRepresentation;
  /**
   * @default 1
   */
  emissiveIntensity?: number;
  /**
   * Below 1 the material renders as transparent.
   * @default 1
   */
  opacity?: number;
  /**
   * @default false
   */
  flatShading?: boolean;
}

export type MeshMaterialSettings = Required<MeshMaterialOptions>;

export interface MeshSurfaceOptions {
  material?: MeshMaterialOptions;
  /**
   * @default false
   */
  castShadow?: boolean;
  /**
   * @default false
   */
  receiveShadow?: boolean;
}

export interface MeshSurfaceSettings {
  material: MeshMaterialSettings;
  castShadow: boolean;
  receiveShadow: boolean;
}

interface MeshSurfaceData {
  material: Systems.JSONObject;
  castShadow: boolean;
  receiveShadow: boolean;
}

// CONSTANTS
export const MESH_SURFACE_DEFAULTS = {
  material: {
    color: "#ffffff",
    roughness: 1,
    metalness: 0,
    emissive: "#000000",
    emissiveIntensity: 1,
    opacity: 1,
    flatShading: false
  },
  castShadow: false,
  receiveShadow: false
} as const satisfies MeshSurfaceSettings;

export function mergeMeshSurface(
  settings: Readonly<MeshSurfaceSettings>,
  options: MeshSurfaceOptions
): MeshSurfaceSettings {
  const {
    castShadow = settings.castShadow,
    receiveShadow = settings.receiveShadow
  } = options;
  const material = mergeDefined(settings.material, options.material ?? {});

  return {
    castShadow,
    receiveShadow,
    material: {
      ...material,
      roughness: THREE.MathUtils.clamp(material.roughness, 0, 1),
      metalness: THREE.MathUtils.clamp(material.metalness, 0, 1),
      emissiveIntensity: Math.max(material.emissiveIntensity, 0),
      opacity: THREE.MathUtils.clamp(material.opacity, 0, 1)
    }
  };
}

export function parseMeshSurface(
  fields: Systems.ComponentData
): MeshSurfaceSettings {
  const defaults = MESH_SURFACE_DEFAULTS;
  const material = fields.object("material") ?? new Systems.ComponentData({});

  return {
    material: {
      color: material.color("color", defaults.material.color),
      roughness: material.number("roughness", defaults.material.roughness),
      metalness: material.number("metalness", defaults.material.metalness),
      emissive: material.color("emissive", defaults.material.emissive),
      emissiveIntensity: material.number(
        "emissiveIntensity",
        defaults.material.emissiveIntensity
      ),
      opacity: material.number("opacity", defaults.material.opacity),
      flatShading: material.boolean("flatShading", defaults.material.flatShading)
    },
    castShadow: fields.boolean("castShadow", defaults.castShadow),
    receiveShadow: fields.boolean("receiveShadow", defaults.receiveShadow)
  };
}

export function captureMeshSurface(
  settings: MeshSurfaceSettings
): MeshSurfaceData {
  const { material, castShadow, receiveShadow } = settings;

  return {
    material: {
      ...material,
      color: toHexColor(material.color),
      emissive: toHexColor(material.emissive)
    },
    castShadow,
    receiveShadow
  };
}
