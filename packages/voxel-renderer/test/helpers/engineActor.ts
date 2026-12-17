// Import Third-party Dependencies
import {
  Systems,
  type Actor
} from "@jolly-pixel/ecs";
import {
  ThreeSceneGraph
} from "@jolly-pixel/backend.three";

export function makeActor(): Actor {
  const world = new Systems.HeadlessWorld({
    graph: new ThreeSceneGraph()
  });

  return world.createActor("map");
}
