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

// Import Internal Dependencies
import { makeLogger } from "./fakes.ts";

export interface FrameRequests {
  invalidations: number;
  keepAlives: Array<() => boolean>;
}

export function makeActor(
  frames: FrameRequests = { invalidations: 0, keepAlives: [] }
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
      context: {},
      logger: makeLogger(),
      invalidate: () => {
        frames.invalidations++;
      },
      keepAlive: (predicate: () => boolean) => {
        frames.keepAlives.push(predicate);

        return () => {
          frames.keepAlives.splice(frames.keepAlives.indexOf(predicate), 1);
        };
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
