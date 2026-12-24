// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { once } from "@openally/emitt";
import type { AnchorRect } from "@jolly-pixel/ui";

// Import Internal Dependencies
import type { TourStepOptions } from "#src/index.ts";
import { TourRun } from "#src/tour/TourRun.ts";
import {
  step,
  tour
} from "../helpers/definitions.ts";

async function seeking(
  target: TourStepOptions["target"]
) {
  const warnings: string[] = [];
  const run = new TourRun(tour([step("one", { target }), step("two", { target })]), {
    warn: (message) => warnings.push(message)
  });
  assert.deepEqual(run.seek(0, (found) => found), { kind: "seeking" }, "before the step shows");
  await once(run, "step");

  return {
    run,
    warnings,
    seek: (now: number) => run.seek(now, (found) => found).kind
  };
}

describe("TourRun target seeking", () => {
  test("anchors a selector target found in the page once it can be measured", async(t) => {
    const element = document.createElement("div");
    element.id = "lantern-target";
    document.body.append(element);
    t.after(() => element.remove());
    const { run } = await seeking(["#lantern-target"]);

    assert.deepEqual(run.seek(0, () => null), { kind: "seeking" });
    assert.deepEqual(run.seek(0, (found) => found), { kind: "anchored", anchor: element });
  });

  test("seeks a missing target for one second per step, then centres the card and warns once", async() => {
    const { run, warnings, seek } = await seeking(["#missing"]);

    assert.deepEqual([100, 1099, 1100, 1600].map(seek), ["seeking", "seeking", "centred", "centred"]);
    assert.deepEqual(warnings, [
      "Tour \"test.tour\" step \"one\": no target found for \"#missing\", the card is centred"
    ]);

    await run.next();
    assert.equal(seek(5000), "seeking");
  });

  test("lights a target that shows up after the card was centred", async() => {
    let rect: AnchorRect | null = null;
    const { seek, warnings } = await seeking(() => rect);
    assert.deepEqual([0, 1000].map(seek), ["seeking", "centred"]);
    assert.match(warnings[0], /no target found for the target function/);

    rect = {
      top: 0,
      left: 0,
      bottom: 10,
      right: 10
    };
    assert.equal(seek(2000), "anchored");
  });

  test("centres the card at once when the target function throws, or without a target", async() => {
    const failing = await seeking(() => {
      throw new Error("no viewport");
    });
    assert.deepEqual([0, 2000].map(failing.seek), ["centred", "centred"]);
    assert.deepEqual(failing.warnings, [
      "Tour \"test.tour\" step \"one\": target failed, Error: no viewport"
    ]);

    const { seek, warnings } = await seeking(undefined);
    assert.equal(seek(0), "centred");
    assert.deepEqual(warnings, []);
  });
});
