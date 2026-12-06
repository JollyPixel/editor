// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  SharedResources,
  type ResourceLease
} from "../../../rendering/resources/SharedResources.ts";
import type { MeshResources } from "./MeshResources.ts";
import type { MeshSurfaceSettings } from "./MeshSurface.ts";

type MaterialSource<TMaterial extends THREE.Material> =
  (surface: MeshSurfaceSettings) => ResourceLease<TMaterial>;

export class SurfaceMesh<TMaterial extends THREE.Material = THREE.Material> {
  static standard(
    parent: THREE.Object3D,
    geometry: ResourceLease<THREE.BufferGeometry>,
    surface: MeshSurfaceSettings,
    resources: MeshResources
  ): SurfaceMesh<THREE.MeshStandardMaterial> {
    return new SurfaceMesh(
      parent,
      geometry,
      surface,
      (settings) => resources.material(settings.material)
    );
  }

  static shaded(
    parent: THREE.Object3D,
    geometry: ResourceLease<THREE.BufferGeometry>,
    surface: MeshSurfaceSettings,
    material: THREE.Material
  ): SurfaceMesh {
    const shader = new SharedResources<THREE.Material>();

    return new SurfaceMesh(parent, geometry, surface, () => shader.lease("shader", () => material));
  }

  readonly mesh: THREE.Mesh<THREE.BufferGeometry, TMaterial>;

  #geometry: ResourceLease<THREE.BufferGeometry>;
  #material: ResourceLease<TMaterial>;
  #source: MaterialSource<TMaterial>;

  constructor(
    parent: THREE.Object3D,
    geometry: ResourceLease<THREE.BufferGeometry>,
    surface: MeshSurfaceSettings,
    source: MaterialSource<TMaterial>
  ) {
    this.#geometry = geometry;
    this.#source = source;
    this.#material = source(surface);
    this.mesh = new THREE.Mesh(geometry.value, this.#material.value);
    this.#applyShadows(surface);
    parent.add(this.mesh);
  }

  replaceGeometry(
    geometry: ResourceLease<THREE.BufferGeometry>
  ): void {
    this.#geometry.release();
    this.#geometry = geometry;
    this.mesh.geometry = geometry.value;
  }

  configure(
    surface: MeshSurfaceSettings
  ): void {
    const next = this.#source(surface);
    if (next.value === this.#material.value) {
      next.release();
    }
    else {
      this.#material.release();
      this.#material = next;
      this.mesh.material = next.value;
    }
    this.#applyShadows(surface);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.#geometry.release();
    this.#material.release();
  }

  #applyShadows(
    surface: MeshSurfaceSettings
  ): void {
    this.mesh.castShadow = surface.castShadow;
    this.mesh.receiveShadow = surface.receiveShadow;
  }
}
