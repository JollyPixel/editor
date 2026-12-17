// Import Third-party Dependencies
import {
  Systems,
  type Actor,
  type RenderHints
} from "@jolly-pixel/ecs";
import {
  ThreeSceneGraph
} from "@jolly-pixel/backend.three";

export interface FrameRequests {
  invalidations: number;
}

export function makeActor(
  frames: FrameRequests = { invalidations: 0 },
  render?: RenderHints
): Actor {
  const world = new Systems.HeadlessWorld({
    graph: new ThreeSceneGraph()
  });
  world.on("invalidate", () => {
    frames.invalidations++;
  });

  return world.createActor("model", { render });
}
