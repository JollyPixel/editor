// Import Node.js Dependencies
import assert from "node:assert/strict";
import { test } from "node:test";

// Import Internal Dependencies
import { popoverFixture } from "../../helpers/interaction/popoverFixture.ts";

test("placeAgainst replaces the anchor box, null falls back", (t) => {
  const toolbar = { top: 10, bottom: 40, left: 20, right: 120 };
  const trigger = { top: 100, bottom: 126, left: 50, right: 80 };
  for (const scenario of ["rect", "null"]) {
    const f = popoverFixture({
      anchor: () => trigger,
      placeAgainst: () => (scenario === "rect" ? toolbar : null)
    });
    t.after(() => f.cleanup());
    t.mock.method(
      f.popover,
      "matches",
      (selector: string) => selector === ":popover-open"
    );
    f.controller.show();

    assert.deepEqual(
      [f.popover.style.left, f.popover.style.top],
      scenario === "rect" ? ["20px", "44px"] : ["50px", "130px"],
      scenario
    );
  }
});

test("a gap callback is read on each placement", (t) => {
  const trigger = { top: 100, bottom: 126, left: 50, right: 80 };
  let gap = 0;
  const f = popoverFixture({
    anchor: () => trigger,
    gap: () => gap
  });
  t.after(() => f.cleanup());
  t.mock.method(
    f.popover,
    "matches",
    (selector: string) => selector === ":popover-open"
  );

  f.controller.show();
  const flush = f.popover.style.top;
  gap = 4;
  f.controller.reposition();

  assert.deepEqual([flush, f.popover.style.top], ["126px", "130px"]);
});
