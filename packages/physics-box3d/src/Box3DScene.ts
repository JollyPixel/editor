// Import Third-party Dependencies
import type {
  Box3DModule,
  b3ShapeId,
  b3Transform,
  b3WorldId
} from "box3d.js/inline";

// Import Internal Dependencies
import type { Box3DBody } from "./Box3DBody.ts";
import type { Box3DCollider } from "./Box3DCollider.ts";

// CONSTANTS
const kGenerations = 0x1_0000;

export class Box3DScene {
  readonly module: Box3DModule;
  readonly world: b3WorldId;

  #colliders = new Map<number, Box3DCollider>();
  #bodies = new Map<Box3DBody, Set<Box3DCollider>>();
  #targets = new Map<Box3DBody, b3Transform>();

  constructor(
    module: Box3DModule,
    world: b3WorldId
  ) {
    this.module = module;
    this.world = world;
  }

  collider(
    id: b3ShapeId
  ): Box3DCollider | undefined {
    return this.#colliders.get(shapeKey(id));
  }

  addBody(
    body: Box3DBody
  ): void {
    this.#bodies.set(body, new Set());
  }

  hasBody(
    body: Box3DBody
  ): boolean {
    return this.#bodies.has(body);
  }

  removeBody(
    body: Box3DBody
  ): void {
    const colliders = this.#bodies.get(body);
    if (colliders === undefined) {
      return;
    }

    this.#bodies.delete(body);
    this.#targets.delete(body);
    this.module.b3DestroyBody(body.native);
    for (const collider of colliders) {
      this.#forget(collider);
    }
  }

  addCollider(
    collider: Box3DCollider
  ): void {
    this.#colliders.set(shapeKey(collider.native), collider);
    this.#bodies.get(collider.body)?.add(collider);
  }

  removeCollider(
    collider: Box3DCollider
  ): void {
    const colliders = this.#bodies.get(collider.body);
    if (colliders?.delete(collider)) {
      this.module.b3DestroyShape(collider.native, true);
      this.#forget(collider);
    }
  }

  queueTarget(
    body: Box3DBody,
    target: b3Transform
  ): void {
    this.#targets.set(body, target);
  }

  applyTargets(
    seconds: number
  ): Box3DBody[] {
    const moved = Array.from(this.#targets.keys());
    for (const [body, target] of this.#targets) {
      this.module.b3Body_SetTargetTransform(body.native, target, seconds, true);
    }
    this.#targets.clear();

    return moved;
  }

  clear(): void {
    for (const collider of this.#colliders.values()) {
      this.#destroyMesh(collider);
    }
    this.#colliders.clear();
    this.#bodies.clear();
    this.#targets.clear();
  }

  #forget(
    collider: Box3DCollider
  ): void {
    this.#colliders.delete(shapeKey(collider.native));
    this.#destroyMesh(collider);
  }

  #destroyMesh(
    collider: Box3DCollider
  ): void {
    if (collider.mesh !== null) {
      this.module.b3DestroyMesh(collider.mesh);
    }
  }
}

function shapeKey(
  id: b3ShapeId
): number {
  return (id.index1 * kGenerations) + id.generation;
}
