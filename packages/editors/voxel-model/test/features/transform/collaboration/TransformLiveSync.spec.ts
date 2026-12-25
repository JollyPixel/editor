// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test,
  type TestContext
} from "node:test";

// Import Third-party Dependencies
import { Emitter } from "@openally/emitt";
import { BlockTransform } from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import { TransformLiveSync } from "#src/features/transform/collaboration/TransformLiveSync.ts";
import { createRoom } from "../../../fixtures/room.ts";
import {
  at,
  pivotMarker
} from "../../../fixtures/blocks.ts";
import { createModelFixture } from "../../../fixtures/model.ts";

function createHarness(
  t: TestContext,
  clip: string | null = null
) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1000 });
  const room = createRoom();
  room.seedPeer("bob");
  const { blocks, addBlock } = createModelFixture();
  const block = addBlock();
  const views = new Emitter<{ change: () => void; }>();
  const frames = { requested: 0 };
  let shown = clip;
  const sync = new TransformLiveSync({
    room,
    blocks,
    view: {
      key: () => shown,
      shownTransform: () => BlockTransform.create(),
      subscribe: (listener) => views.subscribe("change", listener)
    },
    requestFrame: () => frames.requested++
  });
  t.after(() => sync.dispose());

  function receive(
    transformLive: unknown
  ): void {
    room.patchPeerPresence("bob", { transformLive });
  }

  return {
    room,
    block,
    frames,
    sync,
    receive,
    show(key: string): void {
      shown = key;
      views.emit("change");
    },
    drag(x: number, view = clip): void {
      receive({ uuid: block.uuid, transform: at(x), view });
    },
    state: () => [block.position.x, pivotMarker(block).visible]
  };
}

describe("TransformLiveSync", () => {
  test("moves and marks the real block during a peer's drag, and waits in place for its commit", (t) => {
    const { drag, receive, state, frames } = createHarness(t);

    drag(5);
    assert.deepEqual(state(), [5, true]);
    drag(6);
    assert.equal(frames.requested, 2);
    receive(null);
    assert.deepEqual(state(), [6, false]);
  });

  test("puts the block back once its stream is silent for 5 seconds", (t) => {
    const { drag, state, frames } = createHarness(t);

    drag(5);
    t.mock.timers.tick(3000);
    drag(6);
    t.mock.timers.tick(4999);
    assert.deepEqual(state(), [6, true]);
    t.mock.timers.tick(1);
    assert.deepEqual(state(), [0, false]);
    assert.equal(frames.requested, 3);
  });

  test("puts the block back when the peer leaves, and keeps it in place on dispose", (t) => {
    const { drag, state, sync, room } = createHarness(t);

    drag(5);
    room.removePeer("bob");
    assert.deepEqual(state(), [0, false]);

    room.seedPeer("bob");
    drag(5);
    sync.dispose();
    assert.deepEqual(state(), [5, false]);
  });

  test("ignores a malformed stream", (t) => {
    const { block, receive, state } = createHarness(t);
    const { uuid, transform } = block;

    for (const payload of [
      "drag",
      { uuid: 1, transform, view: null },
      { uuid, transform: { position: { x: 5, y: 0, z: "0" } }, view: null },
      { uuid, transform, view: 1 },
      { uuid: "gone", transform, view: null }
    ]) {
      receive(payload);
      assert.deepEqual(state(), [0, false], JSON.stringify(payload));
    }
  });

  test("keeps the peer's selection glow once their drag ends", (t) => {
    const { block, drag, receive } = createHarness(t);

    block.emphasize("#112233", "selection:bob");
    drag(5);
    receive(null);

    assert.equal(pivotMarker(block).visible, true);
  });

  test("shows only the drags made in the view I have open", (t) => {
    for (const [mine, theirs, x] of [
      ["wave", "wave", 5],
      ["wave", "run", 0],
      ["wave", null, 0],
      [null, "wave", 0]
    ] as const) {
      t.mock.timers.reset();
      const { drag, block } = createHarness(t, mine);

      drag(5, theirs);

      assert.equal(block.position.x, x, `${theirs} seen from ${mine}`);
    }
  });

  test("poses a block again once its clip drag is cleared or I leave the clip", (t) => {
    const { drag, receive, show, state } = createHarness(t, "wave");

    drag(5);
    receive(null);
    assert.deepEqual(state(), [0, false]);

    drag(5);
    show("run");
    assert.deepEqual(state(), [0, false]);
  });

  test("publishes the latest transform and its view every 50 ms at most, and null on clear", (t) => {
    const { block, sync, room } = createHarness(t, "wave");
    const { uuid } = block;

    sync.publish(uuid, at(1));
    sync.publish(uuid, at(2));
    sync.publish(uuid, at(3));
    t.mock.timers.tick(50);
    sync.publish(uuid, at(4));
    sync.clear();
    t.mock.timers.tick(50);

    assert.deepEqual(room.presencePatches.map(({ transformLive }) => transformLive), [
      { uuid, transform: at(1), view: "wave" },
      { uuid, transform: at(3), view: "wave" },
      null
    ]);
  });
});
