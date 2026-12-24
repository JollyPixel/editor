// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { FrameScheduler } from "@jolly-pixel/loop";

// Import Internal Dependencies
import { Behavior, Systems } from "../../src/index.ts";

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
    const walker = world.createActor("walker", { parent }).addComponent(Walker);
    let draws = 0;
    world.renderer.on("draw", () => draws++);
    world.connect().start();
    const scheduler = new FrameScheduler();
    world.tick(scheduler.advance(20));
    world.tick(scheduler.advance(40));
    world.dispose();
    assert.deepEqual(walker.transform.global.position, { x: 12, y: 0, z: 0 });
    assert.equal(draws, 2);
    assert.equal(world.input.keyboard.isDown("KeyA"), false);
  });

  test("takes a custom graph and renderer, which holds each render component once", () => {
    const graph = new Systems.HeadlessSceneGraph();
    const renderer = new Systems.HeadlessRenderer({} as HTMLCanvasElement);
    const world = new Systems.HeadlessWorld({ graph, renderer });
    assert.equal(world.sceneManager.graph, graph);
    assert.equal(world.renderer, renderer);
    const camera = { depth: 0, viewport: null, prepareRender: () => undefined };
    const overlay = { ...camera, depth: 1 };
    renderer.addRenderComponent(camera);
    renderer.addRenderComponent(camera);
    renderer.addRenderComponent(overlay);
    assert.deepEqual(renderer.renderComponents, [camera, overlay]);
    renderer.removeRenderComponent(camera);
    assert.deepEqual(renderer.renderComponents, [overlay]);
    renderer.dispose();
    assert.deepEqual(renderer.renderComponents, []);
  });
});
