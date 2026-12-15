// Import Third-party Dependencies
import { ThreeSceneGraph } from "@jolly-pixel/backend.three";
import {
  ActorComponents,
  RenderHints,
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
  const graph = new ThreeSceneGraph();
  const actor: Record<string, unknown> = {
    components: new ActorComponents(),
    render: RenderHints.NONE,
    world: {
      renderer: { source: {}, renderComponents },
      invalidate: () => undefined,
      sceneManager: {
        actors: new Systems.ActorRegistry(graph),
        graph
      }
    }
  };
  actor.node = graph.createNode(actor as unknown as Actor);

  return actor as unknown as Actor;
}
