// Import Third-party Dependencies
import { ThreeSceneGraph } from "@jolly-pixel/backend.three";
import {
  Systems,
  type Actor
} from "@jolly-pixel/ecs";

export function makeActor(): Actor {
  const world = new Systems.World(
    new Systems.HeadlessRenderer({} as HTMLCanvasElement),
    {
      graph: new ThreeSceneGraph(),
      input: {
        connect: () => undefined,
        disconnect: () => undefined,
        sample: () => undefined,
        publish: () => undefined,
        exited: false
      } as unknown as Systems.WorldOptions["input"],
      assetCoordinator: {} as Systems.WorldOptions["assetCoordinator"]
    }
  );

  return world.createActor("terrain");
}
