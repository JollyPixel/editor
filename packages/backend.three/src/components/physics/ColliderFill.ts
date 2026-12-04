// Import Third-party Dependencies
import type { ColliderShape } from "@jolly-pixel/physics";
import {
  scaleCollider,
  type SceneColliderSettings
} from "@jolly-pixel/physics/ecs";
import * as THREE from "three/webgpu";

// CONSTANTS
const kColor = "#4ade80";
const kOpacity = 0.12;
const kRenderOrder = 999;

export class ColliderFill extends THREE.Mesh<
  THREE.BufferGeometry,
  THREE.MeshBasicMaterial
> {
  #shapeKey = "";

  constructor() {
    super(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({
        color: kColor,
        transparent: true,
        opacity: kOpacity,
        depthTest: false,
        depthWrite: false,
        toneMapped: false
      })
    );
    this.name = "ColliderFill";
    this.renderOrder = kRenderOrder;
  }

  draw(
    collider: Readonly<SceneColliderSettings>,
    scale: THREE.Vector3Like,
    origin: THREE.Vector3Like
  ): void {
    const { shape, offset } = scaleCollider(collider, scale);
    const shapeKey = JSON.stringify(shape);
    if (shapeKey !== this.#shapeKey) {
      this.#shapeKey = shapeKey;
      this.geometry.dispose();
      this.geometry = shapeGeometry(shape);
    }
    this.position.copy(offset).add(origin);
  }

  override raycast(): void {
    return;
  }

  override dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

function shapeGeometry(
  shape: ColliderShape
): THREE.BufferGeometry {
  switch (shape.type) {
    case "box": {
      const { x, y, z } = shape.halfExtents;

      return new THREE.BoxGeometry(x * 2, y * 2, z * 2);
    }
    case "sphere":
      return new THREE.SphereGeometry(shape.radius, 32, 16);
    case "capsule":
      return new THREE.CapsuleGeometry(
        shape.radius,
        shape.halfHeight * 2,
        8,
        16
      );
    case "trimesh":
      return new THREE.BufferGeometry();
    default:
      return shape satisfies never;
  }
}
