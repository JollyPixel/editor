// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { PrefabOverrides } from "../../../src/systems/scene/file/index.ts";

test("retarget moves the links it resolves, drops the others and keeps the cleared ones", () => {
  const overrides = PrefabOverrides.from({
    actors: { door: { visible: false } },
    components: {
      hinge: {
        data: { speed: 2 },
        bindings: { near: { actor: "a" }, far: { actor: "b" }, none: null },
        connections: {
          near: { signal: "open", target: "a", method: "show" },
          far: { signal: "open", actor: "b", action: "hide" },
          off: null
        }
      }
    }
  });

  const moved = overrides.retarget((target) => (target.id === "a" ? target.withId("c") : null));

  assert.deepEqual(moved.toFile(), {
    actors: { door: { visible: false } },
    components: {
      hinge: {
        data: { speed: 2 },
        bindings: { near: { actor: "c" }, none: null },
        connections: {
          near: { signal: "open", target: "c", method: "show" },
          off: null
        }
      }
    }
  });
});
