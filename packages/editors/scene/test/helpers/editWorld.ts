// Import Third-party Dependencies
import {
  Actor,
  Systems
} from "@jolly-pixel/ecs";
import {
  ThreeSceneGraph
} from "@jolly-pixel/backend.three";

export interface EditWorld {
  world: Systems.World;
  sceneManager: Systems.SceneManager;
  animating: () => boolean;
}

export function createEditWorld(): EditWorld {
  const keepAlives = new Set<() => boolean>();
  const world = {
    logger: new Systems.Logger(),
    sceneManager: null as unknown as Systems.SceneManager,
    invalidate: () => undefined,
    keepAlive(
      predicate: () => boolean
    ) {
      keepAlives.add(predicate);

      return () => keepAlives.delete(predicate);
    },
    createActor(name: string) {
      return new Actor(world as unknown as Systems.World, { name });
    }
  };
  const sceneManager = new Systems.SceneManager(
    world as unknown as Systems.World,
    new ThreeSceneGraph()
  );
  world.sceneManager = sceneManager;

  return {
    world: world as unknown as Systems.World,
    sceneManager,
    animating: () => [...keepAlives].some((predicate) => predicate())
  };
}
