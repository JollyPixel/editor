// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  SharedResources,
  type ResourceLease
} from "../../../rendering/resources/SharedResources.ts";
import { toHexColor } from "../../../utils/toHexColor.ts";
import {
  createMeshGeometry,
  type MeshGeometry
} from "./MeshGeometry.ts";
import type { MeshMaterialSettings } from "./MeshSurface.ts";

export class MeshResources {
  readonly #materials = new SharedResources<THREE.MeshStandardMaterial>();
  readonly #geometries = new SharedResources<THREE.BufferGeometry>();

  get materialCount(): number {
    return this.#materials.size;
  }

  get geometryCount(): number {
    return this.#geometries.size;
  }

  material(
    settings: Readonly<MeshMaterialSettings>
  ): ResourceLease<THREE.MeshStandardMaterial> {
    return this.#materials.lease(
      JSON.stringify([
        toHexColor(settings.color),
        settings.roughness,
        settings.metalness,
        toHexColor(settings.emissive),
        settings.emissiveIntensity,
        settings.opacity,
        settings.flatShading
      ]),
      () => new THREE.MeshStandardMaterial({
        color: settings.color,
        roughness: settings.roughness,
        metalness: settings.metalness,
        emissive: settings.emissive,
        emissiveIntensity: settings.emissiveIntensity,
        opacity: settings.opacity,
        transparent: settings.opacity < 1,
        flatShading: settings.flatShading
      })
    );
  }

  geometry(
    settings: Readonly<MeshGeometry>
  ): ResourceLease<THREE.BufferGeometry> {
    return this.#geometries.lease(
      JSON.stringify(settings),
      () => createMeshGeometry(settings)
    );
  }
}
