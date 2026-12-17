// Import Node.js Dependencies
import { mock } from "node:test";

// Import Third-party Dependencies
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { ThreeSceneGraph } from "../../../src/scene/ThreeSceneGraph.ts";
import { installFakeAudioContext } from "../audio/FakeAudioContext.ts";

export function createActorMock() {
  installFakeAudioContext();
  const renderer = {
    addRenderComponent: mock.fn(),
    removeRenderComponent: mock.fn()
  };
  const input = {
    getMouseDelta: mock.fn(() => {
      return { x: 0, y: 0 };
    }),
    keyboard: {
      isDown: mock.fn((_key: string) => false)
    },
    mouse: {
      isDown: mock.fn(() => false),
      wasJustReleased: mock.fn(() => false)
    }
  };
  const time = {
    delta: 0.1,
    unscaledDelta: 0.1
  };
  const world = Object.assign(new Systems.HeadlessWorld({
    graph: new ThreeSceneGraph(),
    renderer: renderer as unknown as Systems.Renderer<any>,
    input: input as unknown as Systems.WorldOptions["input"]
  }), { time });
  const actor = world.createActor("camera");

  return {
    actor,
    object3D: actor.node.object3D,
    transform: actor.transform,
    renderer,
    input,
    time
  };
}

export type ActorMock = ReturnType<typeof createActorMock>;
