// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { foldAssetEvent } from "#src/index.ts";
import {
  COUNTER_INCREMENTED,
  counterHandler,
  upcastLegacyIncrement
} from "../../helpers/kinds.ts";
import { assetEvent } from "../../helpers/events.ts";

describe("foldAssetEvent", () => {
  test("applies a command the protocol accepts", () => {
    const handler = counterHandler();
    const state = handler.create("a1");

    foldAssetEvent(
      handler,
      state,
      assetEvent(COUNTER_INCREMENTED, { action: "increment" })
    );
    foldAssetEvent(
      handler,
      state,
      assetEvent(COUNTER_INCREMENTED, { action: "increment" })
    );

    assert.strictEqual(state.value, 2);
  });

  test("ignores a command payload the protocol rejects", () => {
    const handler = counterHandler();
    const state = handler.create("a1");

    foldAssetEvent(
      handler,
      state,
      assetEvent(COUNTER_INCREMENTED, { action: "decrement" })
    );
    foldAssetEvent(handler, state, assetEvent(COUNTER_INCREMENTED, null));

    assert.strictEqual(state.value, 0);
  });

  test("upcasts a stored command before the protocol parses it", () => {
    const counter = counterHandler();
    assert.ok(counter.commands);
    const handler = {
      ...counter,
      commands: {
        ...counter.commands,
        upcast: upcastLegacyIncrement
      }
    };
    const state = handler.create("a1");

    const folded = foldAssetEvent(
      handler,
      state,
      assetEvent(COUNTER_INCREMENTED, { action: "inc" })
    );

    assert.deepEqual(folded, { action: "increment" });
    assert.strictEqual(state.value, 1);
  });

  test("hands the state being folded to the upcast", () => {
    const counter = counterHandler();
    assert.ok(counter.commands);
    const seen: unknown[] = [];
    const handler = {
      ...counter,
      commands: {
        ...counter.commands,
        upcast(stored: unknown, state?: unknown) {
          seen.push(state);

          return stored;
        }
      }
    };
    const state = handler.create("a1");

    foldAssetEvent(
      handler,
      state,
      assetEvent(COUNTER_INCREMENTED, { action: "increment" })
    );

    assert.deepEqual(seen, [state]);
    assert.strictEqual(seen[0], state);
  });
});
