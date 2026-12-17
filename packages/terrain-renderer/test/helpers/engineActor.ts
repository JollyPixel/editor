// Import Third-party Dependencies
import { ThreeSceneGraph } from "@jolly-pixel/backend.three";
import {
  Systems,
  type Actor
} from "@jolly-pixel/ecs";
import type * as THREE from "three";

export interface FakeRenderComponent {
  depth: number;
  threeCamera: THREE.Camera;
}

export function makeActor(
  renderComponents: readonly FakeRenderComponent[]
): Actor {
  const world = new Systems.HeadlessWorld({
    graph: new ThreeSceneGraph(),
    renderer: {
      source: {},
      renderComponents
    } as unknown as Systems.Renderer<any>
  });

  return world.createActor("terrain");
}
