// Import Node.js Dependencies
import assert from "node:assert/strict";
import { test } from "node:test";

// Import Internal Dependencies
import { PointerResize } from "../src/PointerResize.ts";
import { makeTarget } from "./mocks.ts";

test("PointerResize detaches from its handle once, however often it is disposed", (t) => {
  const handle = makeTarget();
  const detach = t.mock.method(handle, "removeEventListener");
  const pointerResize = new PointerResize({
    handle,
    dragToken: "vertical",
    canStart: () => true,
    onStart: () => assert.fail("no drag should start"),
    onMove: () => undefined,
    onEnd: () => undefined
  });

  pointerResize.dispose();
  pointerResize.dispose();
  handle.dispatchEvent(new PointerEvent("pointerdown"));

  assert.equal(detach.mock.callCount(), 1);
});
