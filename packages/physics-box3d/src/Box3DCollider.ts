// Import Third-party Dependencies
import {
  COLLIDER_DEFAULTS,
  type ColliderDesc,
  type PhysicsCollider
} from "@jolly-pixel/physics";
import type {
  b3MeshData,
  b3ShapeId
} from "box3d.js/inline";

// Import Internal Dependencies
import type { Box3DBody } from "./Box3DBody.ts";
import type { Box3DScene } from "./Box3DScene.ts";
import { createShape } from "./shapes.ts";

export class Box3DCollider implements PhysicsCollider {
  readonly body: Box3DBody;
  readonly sensor: boolean;
  readonly native: b3ShapeId;
  readonly mesh: b3MeshData | null;

  #scene: Box3DScene;

  constructor(
    body: Box3DBody,
    scene: Box3DScene,
    desc: ColliderDesc
  ) {
    this.body = body;
    this.sensor = desc.sensor ?? COLLIDER_DEFAULTS.sensor;
    this.#scene = scene;

    const { id, mesh } = createShape(scene.module, body.native, desc);
    this.native = id;
    this.mesh = mesh;
    scene.addCollider(this);
  }

  detach(): void {
    this.#scene.removeCollider(this);
  }
}
