// Import Third-party Dependencies
import * as THREE from "three";

export interface GizmoPartClip {
  eye: THREE.Vector3;
  margin: number;
}

export interface GizmoPartOptions {
  geometry: THREE.BufferGeometry;
  color: THREE.ColorRepresentation;
  opacity?: number;
  order: number;
  side?: THREE.Side;
  clip?: GizmoPartClip | null;
}

export class GizmoPart {
  readonly geometry: THREE.BufferGeometry;
  readonly color: THREE.Color;
  readonly side: THREE.Side;
  readonly clip: GizmoPartClip | null;
  opacity: number;
  order: number;

  #baseOpacity: number;

  constructor(
    options: GizmoPartOptions
  ) {
    const {
      geometry,
      color,
      opacity = 1,
      order,
      side = THREE.FrontSide,
      clip = null
    } = options;

    this.geometry = geometry;
    this.color = new THREE.Color(color);
    this.opacity = opacity;
    this.order = order;
    this.side = side;
    this.clip = clip;
    this.#baseOpacity = opacity;
  }

  get vertexCount(): number {
    return this.geometry.getAttribute("position").count;
  }

  fade(
    scale: number
  ): void {
    this.opacity = this.#baseOpacity * scale;
  }

  trianglesFrom(
    firstVertex: number
  ): number[] {
    const index = this.geometry.getIndex();
    const count = index?.count ?? this.vertexCount;
    const triangles: number[] = [];

    for (let corner = 0; corner < count; corner += 3) {
      const [a, b, c] = [corner, corner + 1, corner + 2].map(
        (at) => firstVertex + (index?.getX(at) ?? at)
      );
      if (this.side !== THREE.BackSide) {
        triangles.push(a, b, c);
      }
      if (this.side !== THREE.FrontSide) {
        triangles.push(a, c, b);
      }
    }

    return triangles;
  }
}
