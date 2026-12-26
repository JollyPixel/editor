// Import Third-party Dependencies
import {
  Actor,
  Systems
} from "@jolly-pixel/ecs";
import { ThreeSceneGraph } from "@jolly-pixel/backend.three";

export function createEditWorld() {
  const keepAlives = new Set<() => boolean>();
  const fake = {
    logger: new Systems.Logger(),
    invalidate: () => undefined,
    keepAlive(
      predicate: () => boolean
    ) {
      keepAlives.add(predicate);

      return () => keepAlives.delete(predicate);
    },
    createActor: (name: string): Actor => new Actor(world, { name })
  };
  const world = fake as unknown as Systems.World;
  Object.assign(fake, {
    sceneManager: new Systems.SceneManager(world, new ThreeSceneGraph())
  });

  return {
    world,
    animating: () => [...keepAlives].some((predicate) => predicate())
  };
}
