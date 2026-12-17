// Import Internal Dependencies
import { Actor } from "../../../src/actor/index.ts";
import { HeadlessWorld } from "../../../src/systems/HeadlessWorld.ts";

export function createRegistry() {
  const world = new HeadlessWorld();
  const { sceneManager } = world;

  return {
    world,
    registry: sceneManager.actors,
    createActor(name: string, parent: Actor | null = null) {
      return new Actor(world, { name, parent });
    }
  };
}
