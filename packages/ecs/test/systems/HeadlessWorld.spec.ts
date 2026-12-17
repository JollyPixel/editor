// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { FrameScheduler } from "@jolly-pixel/loop";

// Import Internal Dependencies
import {
  Behavior,
  Systems
} from "../../src/index.ts";

// CONSTANTS
const kFixedDelta60 = 1000 / 60;

class Walker extends Behavior {
  update(): void {
    this.actor.transform.local.move({ x: 1, y: 0, z: 0 });
  }
}

describe("Systems.HeadlessWorld", () => {
  test("runs behaviors, transforms, inputs and draws without a DOM", () => {
    const world = new Systems.HeadlessWorld();
    const parent = world.createActor("parent");
    parent.transform.local.position = { x: 10, y: 0, z: 0 };
    const walker = world.createActor("walker", { parent });
    walker.addComponent(Walker);
    let draws = 0;
    world.renderer.on("draw", () => draws++);

    world.connect().start();
    const scheduler = new FrameScheduler();
    world.tick(scheduler.advance(kFixedDelta60));
    world.tick(scheduler.advance(kFixedDelta60 * 2));
    world.dispose();

    assert.deepEqual(walker.transform.global.position, { x: 12, y: 0, z: 0 });
    assert.strictEqual(draws, 2);
    assert.strictEqual(world.input.keyboard.isDown("KeyA"), false);
  });

  test("loads a scene without assets and takes a custom graph and renderer", () => {
    const graph = new Systems.HeadlessSceneGraph();
    const renderer = new Systems.HeadlessRenderer({} as HTMLCanvasElement);
    const world = new Systems.HeadlessWorld({ graph, renderer });
    class Level extends Systems.Scene {
      override awake(): void {
        this.world.createActor("floor");
      }
    }

    world.sceneManager.loadScene(new Level("level"));
    world.sceneManager.beginFrame();

    assert.notStrictEqual(world.sceneManager.findActor("floor"), null);
    assert.strictEqual(world.sceneManager.graph, graph);
    assert.strictEqual(world.renderer, renderer);
  });
});
