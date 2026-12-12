// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { Actor, LayerMask } from "../src/index.ts";
import { createHeadlessWorld } from "./helpers/world/headlessWorld.ts";

function createActor(
  layers?: LayerMask
) {
  const world = createHeadlessWorld() as any;
  const applied: number[] = [];
  world.sceneManager.graph.createNode = () => {
    return {
      attach: () => undefined,
      seat: () => undefined,
      rename: () => undefined,
      show: () => undefined,
      applyLayers: (mask: LayerMask) => applied.push(mask.bits),
      place: () => undefined,
      dispose: () => undefined
    };
  };

  return {
    actor: new Actor(world, { name: "actor", layers }),
    applied
  };
}

describe("Actor layers", () => {
  test("starts on the default layer and pushes it to its node", () => {
    const { actor, applied } = createActor();

    assert.strictEqual(actor.layers, LayerMask.DEFAULT);
    assert.deepEqual(applied, [0b1]);
  });

  test("pushes the layers it starts on to its node", () => {
    const { actor, applied } = createActor(LayerMask.from([2]));

    assert.deepEqual([...actor.layers.layers()], [2]);
    assert.deepEqual(applied, [0b100]);
  });

  test("pushes a changed mask to its node and skips an equal one", () => {
    const { actor, applied } = createActor();

    actor.layers = LayerMask.from([0, 1]);
    actor.layers = new LayerMask(0b11);
    actor.layers = LayerMask.DEFAULT;

    assert.deepEqual(applied, [0b1, 0b11, 0b1]);
  });
});
