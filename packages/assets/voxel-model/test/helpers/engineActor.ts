// Import Third-party Dependencies
import {
  ActorComponents,
  RenderHints,
  Systems,
  type Actor
} from "@jolly-pixel/ecs";
import {
  ThreeSceneGraph
} from "@jolly-pixel/backend.three";

export interface FrameRequests {
  invalidations: number;
}

export function makeActor(
  frames: FrameRequests = { invalidations: 0 }
): Actor {
  const graph = new ThreeSceneGraph();
  const actor: Record<string, unknown> = {
    components: new ActorComponents(),
    render: RenderHints.NONE,
    addComponentAndGet: (
      Component: new(actor: Actor, options: unknown) => unknown,
      options: unknown
    ) => new Component(actor as unknown as Actor, options),
    world: {
      invalidate: () => {
        frames.invalidations++;
      },
      sceneManager: {
        actors: new Systems.ActorRegistry(graph),
        graph
      }
    }
  };
  actor.node = graph.createNode(actor as unknown as Actor);

  return actor as unknown as Actor;
}
