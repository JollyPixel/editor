// Import Node.js Dependencies
import assert from "node:assert/strict";
import { test } from "node:test";

// Import Internal Dependencies
import { popoverFixture } from "../../helpers/interaction/popoverFixture.ts";

test("keepWhileEditing ignores a leave while the popover holds focus or a button", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const f = popoverFixture({
    closeOnHoverLeave: {
      keepWhileEditing: true
    }
  });
  t.after(() => f.cleanup());
  let focused = true;
  t.mock.method(
    f.popover,
    "matches",
    (selector: string) => selector === ":popover-open" ||
      (selector === ":focus-within" && focused)
  );
  const close = t.mock.method(f.popover, "hidePopover", () => undefined);
  f.popover.addEventListener("pointerenter", f.controller.onPointerEnter);
  function visit(
    buttons: number
  ): void {
    f.popover.dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }));
    f.controller.onPointerLeave(new PointerEvent("pointerleave", {
      pointerType: "mouse",
      buttons
    }));
    t.mock.timers.tick(1000);
  }

  visit(0);
  assert.equal(close.mock.callCount(), 0);

  focused = false;
  visit(1);
  assert.equal(close.mock.callCount(), 0);

  visit(0);
  assert.equal(close.mock.callCount(), 1);
});
