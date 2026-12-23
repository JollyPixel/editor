// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ASSET_CREATED,
  ASSET_DELETED,
  ASSET_RENAMED,
  ASSET_UPDATED,
  binaryAssetKind,
  foldAssetEvent,
  writeData
} from "#src/index.ts";
import {
  COUNTER_INCREMENTED,
  counterHandler,
  tileHandler,
  upcastLegacyIncrement
} from "../../helpers/kinds.ts";
import { bytes } from "../../helpers/bytes.ts";
import { assetEvent } from "../../helpers/events.ts";

describe("foldAssetEvent — lifecycle", () => {
  test("loads each written content, ignores other events and clears on delete", async() => {
    const state = binaryAssetKind.create("a1");
    const updated = assetEvent(ASSET_UPDATED, await writeData("a.png", "binary", bytes("two")));
    const steps = [
      [assetEvent(ASSET_CREATED, await writeData("a.png", "binary", bytes("one"))), "one"],
      [updated, "two"],
      [assetEvent("pixelart.stroke.applied", { x: 1 }), "two"],
      [assetEvent(ASSET_UPDATED, { path: "a.png" }), "two"],
      [assetEvent(ASSET_RENAMED, { from: "a.png", to: "b.png", kind: "binary", hash: "h" }), "two"]
    ] as const;
    assert.deepEqual(await binaryAssetKind.serialize(state), bytes(""));

    for (const [event, content] of steps) {
      assert.strictEqual(foldAssetEvent(binaryAssetKind, state, event), null);
      assert.deepEqual(
        await binaryAssetKind.serialize(state),
        bytes(content),
        event.eventType
      );
    }
    state.bytes.fill(0);
    assert.deepEqual(Reflect.get(Object(updated.eventData), "content").data, bytes("two"));

    foldAssetEvent(
      binaryAssetKind,
      state,
      assetEvent(ASSET_DELETED, { path: "b.png", kind: "binary" })
    );
    assert.deepEqual(await binaryAssetKind.serialize(state), bytes(""));
  });

  test("loads written parts from the event and kept parts from the held ones", async() => {
    const handler = tileHandler();
    const state = handler.create("a1");
    const event = assetEvent(ASSET_UPDATED, await writeData("w.tiles", "tiles", bytes("a,b"), [], {
      written: new Map([["a", bytes("lava")]]),
      kept: new Map([["b", { hash: "h", size: 4, at: 1 }]])
    }));

    foldAssetEvent(handler, state, event, new Map([["b", bytes("sand")]]));

    assert.deepEqual([...state.tiles], [["a", "lava"], ["b", "sand"]]);
    assert.throws(
      () => foldAssetEvent(handler, state, event),
      /Part "b" of asset "a1" is held at version 1/
    );
  });
});

describe("foldAssetEvent — commands", () => {
  test("applies the commands the protocol accepts", () => {
    const handler = counterHandler();
    const state = handler.create("a1");

    for (const eventData of [
      { action: "increment" },
      { action: "decrement" },
      null,
      { action: "increment" }
    ]) {
      foldAssetEvent(handler, state, assetEvent(COUNTER_INCREMENTED, eventData));
    }

    assert.strictEqual(state.value, 2);
  });

  test("upcasts a stored command, given the state, before parsing it", (t) => {
    const counter = counterHandler();
    assert.ok(counter.commands);
    const upcast = t.mock.fn(upcastLegacyIncrement);
    const handler = {
      ...counter,
      commands: { ...counter.commands, upcast }
    };
    const state = handler.create("a1");

    const folded = foldAssetEvent(
      handler,
      state,
      assetEvent(COUNTER_INCREMENTED, { action: "inc" })
    );

    assert.deepEqual(folded, { action: "increment" });
    assert.strictEqual(state.value, 1);
    assert.strictEqual((upcast.mock.calls[0].arguments as unknown[])[1], state);
  });
});
