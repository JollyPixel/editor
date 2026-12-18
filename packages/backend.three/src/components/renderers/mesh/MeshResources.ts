// Import Third-party Dependencies
import type { Systems } from "@jolly-pixel/ecs";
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
  readonly #fields = new SharedResources<THREE.DataTexture, Systems.ScalarField>();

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

  fieldTexture(
    field: Systems.ScalarField
  ): ResourceLease<THREE.DataTexture> {
    return this.#fields.lease(field, () => {
      const texture = new THREE.DataTexture(
        field.data,
        field.width,
        field.height,
        THREE.RedFormat
      );
      texture.magFilter = THREE.LinearFilter;
      texture.minFilter = THREE.LinearFilter;
      texture.needsUpdate = true;

      return texture;
    });
  }
}
