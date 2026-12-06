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

export function sceneActor(): Actor {
  const graph = new ThreeSceneGraph();
  const actor: Record<string, unknown> = {
    components: new ActorComponents(),
    render: RenderHints.NONE,
    world: {
      invalidate: () => void 0,
      sceneManager: {
        actors: new Systems.ActorRegistry(graph),
        graph
      }
    }
  };
  actor.node = graph.createNode(actor as unknown as Actor);

  return actor as unknown as Actor;
}
