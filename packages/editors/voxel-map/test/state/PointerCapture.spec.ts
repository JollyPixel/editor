// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Internal Dependencies
import { PointerCapture } from "../../src/state/PointerCapture.ts";

describe("PointerCapture", () => {
  test("stays captured until every owner releases, ignoring any other release", () => {
    const pointer = new PointerCapture();
    const [gizmo, box] = [{}, {}];
    const changes: boolean[] = [];
    pointer.subscribe("change", (captured) => changes.push(captured));

    pointer.capture(gizmo);
    pointer.capture(box);
    pointer.release(gizmo);
    pointer.release({});
    assert.equal(pointer.captured, true);

    pointer.release(box);
    assert.equal(pointer.captured, false);
    assert.deepEqual(changes, [true, false]);
  });
});
