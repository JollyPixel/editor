// Import Node.js Dependencies
import type { TestContext } from "node:test";

// Import Third-party Dependencies
import { Emitter } from "@openally/emitt";
import * as THREE from "three";

// Import Internal Dependencies
import {
  TerrainView,
  type Terrain,
  type TerrainEvents,
  type TerrainViewOptions
} from "#src/index.ts";

type BatchMesh = THREE.Mesh<THREE.InstancedBufferGeometry>;

export function camera(
  position: THREE.Vector3Like,
  target: THREE.Vector3Like = { x: 600, y: 0, z: 32 },
  fov = 60
): THREE.PerspectiveCamera {
  const result = new THREE.PerspectiveCamera(fov, 1, 0.1, 10_000);
  result.position.copy(position);
  result.lookAt(target.x, target.y, target.z);

  return result;
}

export function viewSetup(
  terrain: Terrain,
  options: TerrainViewOptions = {}
) {
  const changes = new Emitter<TerrainEvents>();
  const requests = { frames: 0 };
  const view = new TerrainView(terrain, { changes, requestFrame: () => requests.frames++, ...options });
  const batches = view.root.children as BatchMesh[];

  return { terrain, changes, view, batches, requests };
}

export function rows(
  { geometry }: BatchMesh,
  name: string
): number[][] {
  const attribute = geometry.getAttribute(name);

  return Array.from({ length: geometry.instanceCount }, (_, index) => (
    Array.from({ length: attribute.itemSize }, (_, component) => attribute.getComponent(index, component))
  ));
}

export function mockClock(
  t: TestContext
) {
  const clock = { now: 1000 };
  t.mock.method(performance, "now", () => clock.now);

  return clock;
}
