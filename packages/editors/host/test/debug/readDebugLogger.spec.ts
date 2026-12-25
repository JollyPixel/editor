// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  DEBUG_STORAGE_KEY,
  readDebugLogger
} from "#src/debug/readDebugLogger.ts";

// CONSTANTS
const kNamespaces = ["host.boot", "studio.tabs", "editor", "editor.scene"];

describe("readDebugLogger", () => {
  test("enables the namespaces of ?debug, or else the stored ones", () => {
    for (const [search, stored, expected] of [
      ["", null, []],
      ["?debug=host.*, studio.tabs", "editor", ["host.boot", "studio.tabs"]],
      ["?debug", null, kNamespaces],
      ["", "editor.*", ["editor", "editor.scene"]]
    ] as const) {
      const logger = readDebugLogger({
        search,
        storage: {
          getItem: (key) => (key === DEBUG_STORAGE_KEY ? stored : null)
        }
      });

      assert.deepEqual(
        kNamespaces.filter((namespace) => logger.child({ namespace }).isNamespaceEnabled()),
        expected,
        `${search} ${stored}`
      );
      assert.equal(logger.isLevelEnabled("trace"), true);
    }
  });

  test("enables nothing when the storage throws", () => {
    const logger = readDebugLogger({
      search: "",
      storage: {
        getItem: () => {
          throw new Error("denied");
        }
      }
    });

    assert.equal(logger.child({ namespace: "host.boot" }).isNamespaceEnabled(), false);
  });
});
