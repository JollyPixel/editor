// Import Third-party Dependencies
import { ThreeSceneGraph } from "@jolly-pixel/backend.three";
import {
  Systems,
  type Actor
} from "@jolly-pixel/ecs";

export function makeActor(): Actor {
  const world = new Systems.HeadlessWorld({
    graph: new ThreeSceneGraph()
  });

  return world.createActor("terrain");
}
