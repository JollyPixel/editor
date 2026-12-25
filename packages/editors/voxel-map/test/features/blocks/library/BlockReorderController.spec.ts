// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import type { ReactiveController } from "lit";

// Import Internal Dependencies
import {
  BlockReorderController,
  type BlockMoveDetail
} from "../../../../src/features/blocks/library/BlockReorderController.ts";

// CONSTANTS
const kCellWidth = 10;

function setup(
  blockIds: readonly number[] = [11, 12, 13]
) {
  const scroller = document.createElement("div");
  document.body.append(scroller);
  const controllers: ReactiveController[] = [];
  const moves: BlockMoveDetail[] = [];
  const blocks = blockIds.map((id) => {
    return { id };
  });
  const state = {
    top: 0,
    updates: 0
  };
  const reorder = new BlockReorderController({
    addController: (controller) => controllers.push(controller),
    removeController: () => undefined,
    requestUpdate: () => state.updates++,
    updateComplete: Promise.resolve(true)
  }, {
    scroller: () => scroller,
    blocks: () => blocks,
    blockAt: (clientX) => blockIds[Math.floor(clientX / kCellWidth)] ?? null,
    cellOrigin: (index) => {
      return {
        clientX: index * kCellWidth,
        clientY: state.top
      };
    },
    landingIndexAt: (clientX) => Math.min(
      Math.floor(clientX / kCellWidth),
      blockIds.length - 1
    ),
    onMove: (detail) => moves.push(detail)
  });
  assert.deepEqual(controllers, [reorder]);

  function pointer(
    type: string,
    clientX: number,
    init: PointerEventInit = {}
  ): PointerEvent {
    return new PointerEvent(type, {
      pointerId: 1,
      clientX,
      clientY: 0,
      button: 0,
      ...init
    });
  }

  return {
    scroller,
    reorder,
    blocks,
    moves,
    state,
    press: (clientX: number, init?: PointerEventInit) => reorder.begin(
      pointer("pointerdown", clientX, init)
    ),
    send: (type: string, clientX = 28, init?: PointerEventInit) => scroller.dispatchEvent(
      pointer(type, clientX, init)
    ),
    escape: () => scroller.dispatchEvent(new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true
    })),
    arranged: () => reorder.arranged.map(({ id }) => id)
  };
}

describe("BlockReorderController", () => {
  test("moves the pressed block to its landing cell past the threshold", () => {
    const { reorder, moves, state, press, send } = setup();

    press(2);
    send("pointermove", 4);
    assert.equal(reorder.dragging, false);

    send("pointermove");
    assert.equal(reorder.dragging, true);
    assert.equal(reorder.drag?.blockId, 11);
    assert.equal(reorder.drag?.landing, 2);
    assert.ok(state.updates > 0);

    send("pointerup");
    assert.equal(reorder.drag, null);
    assert.deepEqual(moves, [{ id: 11, toIndex: 2 }]);
    assert.equal(reorder.consumeClick(), true);
    assert.equal(reorder.consumeClick(), false);
  });

  test("arranges the lifted block at its landing cell while dragging", () => {
    const { reorder, blocks, press, send, escape, arranged } = setup();
    assert.equal(reorder.arranged, blocks);

    press(2);
    send("pointermove");
    const held = reorder.arranged;
    assert.deepEqual(arranged(), [12, 13, 11]);
    send("pointermove", 29);
    assert.equal(reorder.arranged, held);
    send("pointermove", 15);
    assert.deepEqual(arranged(), [12, 11, 13]);

    escape();
    assert.equal(reorder.arranged, blocks);
  });

  test("keeps the grab offset measured at the press while the list scrolls", () => {
    const { reorder, state, press, send } = setup();

    state.top = 1;
    press(13, { clientY: 4 });
    state.top = -10;
    send("pointermove", 28, { clientY: 4 });

    assert.deepEqual(reorder.drag?.grab, {
      clientX: 3,
      clientY: 3
    });
  });

  test("leaves a single block or a press below the threshold to the click", () => {
    const single = setup([11]);
    single.press(2);
    single.send("pointermove");
    const still = setup();
    still.press(2);
    still.send("pointermove", 3);

    for (const { reorder, moves, send } of [single, still]) {
      assert.equal(reorder.dragging, false);
      send("pointerup", 3);
      assert.deepEqual(moves, []);
      assert.equal(reorder.consumeClick(), false);
    }
  });

  test("ignores a drop that keeps the block in place", () => {
    const { reorder, moves, press, send } = setup();

    press(15);
    send("pointermove", 10);
    assert.equal(reorder.dragging, true);
    send("pointerup", 10);

    assert.deepEqual(moves, []);
  });

  test("cancels on Escape, kept from other listeners, a lost capture or a disconnected host", () => {
    const escapes: string[] = [];
    function listener(
      { key }: KeyboardEvent
    ): void {
      escapes.push(key);
    }
    window.addEventListener("keydown", listener);

    for (const cancel of ["escape", "lostpointercapture", "disconnect"]) {
      const { scroller, reorder, moves, press, send, escape } = setup();
      press(2);
      send("pointermove");
      assert.equal(reorder.dragging, true);

      if (cancel === "escape") {
        escape();
      }
      else if (cancel === "disconnect") {
        reorder.hostDisconnected();
      }
      else {
        send(cancel);
      }
      send("pointerup");

      assert.equal(reorder.dragging, false, cancel);
      assert.equal(scroller.hasPointerCapture(1), false, cancel);
      assert.deepEqual(moves, [], cancel);
      assert.equal(reorder.consumeClick(), false, cancel);
    }
    window.removeEventListener("keydown", listener);
    assert.deepEqual(escapes, []);
  });

  test("ignores secondary buttons and presses outside a block", () => {
    const { reorder, press, send } = setup();

    press(2, { button: 2 });
    press(99);
    send("pointermove");

    assert.equal(reorder.dragging, false);
  });
});
