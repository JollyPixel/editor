// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import { setImmediate } from "node:timers/promises";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { once } from "@openally/emitt";
import { inputLayers } from "@jolly-pixel/ui";

// Import Internal Dependencies
import type { TourStepOptions } from "#src/index.ts";
import { StepInput } from "#src/element/StepInput.ts";
import { TourRun } from "#src/tour/TourRun.ts";
import {
  step,
  tour
} from "../helpers/definitions.ts";

async function follow(
  t: TestContext,
  steps?: TourStepOptions[],
  at?: string
) {
  const run = new TourRun(tour(steps), { at });
  await once(run, "step");
  const input = new StepInput(Object.assign(document.createElement("div"), {
    addController: () => undefined,
    removeController: () => undefined,
    requestUpdate: () => undefined,
    updateComplete: Promise.resolve(true)
  }));
  input.follow(run);
  t.after(() => input.release());

  return { run, input };
}

function keydown(
  key: string,
  init: KeyboardEventInit = {}
): KeyboardEvent {
  return new KeyboardEvent("keydown", {
    key,
    bubbles: true,
    composed: true,
    cancelable: true,
    ...init
  });
}

async function press(
  event: KeyboardEvent,
  target: EventTarget = window
): Promise<boolean> {
  target.dispatchEvent(event);
  await setImmediate();

  return event.defaultPrevented;
}

describe("StepInput", () => {
  for (const [key, expected] of [
    ["ArrowRight", "three"],
    ["Enter", "three"],
    ["ArrowLeft", "one"],
    ["Escape", "skipped"]
  ]) {
    test(`moves a passive step with ${key}`, async(t) => {
      const { run } = await follow(t, undefined, "two");

      assert.equal(await press(keydown(key)), true);
      assert.equal(run.state === "running" ? run.step.id : run.state, expected);
    });
  }

  test("ignores a held modifier, a key pressed before the step, and Enter on a button", async(t) => {
    const opening = keydown("Enter");
    const button = document.createElement("button");
    document.body.append(button);
    t.after(() => button.remove());
    const { run } = await follow(t);

    for (const modifier of ["ctrlKey", "metaKey", "altKey"]) {
      assert.equal(await press(keydown("ArrowRight", { [modifier]: true })), false, modifier);
    }
    assert.equal(await press(opening), false, "pressed before the step");
    assert.equal(await press(keydown("Enter"), button), false, "Enter on a button");
    assert.equal(run.step.id, "one");
  });

  test("frees the keyboard on an interactive step and takes it back on the next passive one", async(t) => {
    const placed = Promise.withResolvers<void>();
    const { run, input } = await follow(t, [
      step("intro"),
      step("place", { until: () => placed.promise }),
      step("done")
    ]);
    assert.equal(inputLayers.open, true);

    await run.next();
    input.follow(run);
    assert.equal(inputLayers.open, false);
    assert.equal(await press(keydown("Escape")), false);
    assert.equal(run.step.id, "place");

    placed.resolve();
    await once(run, "step");
    input.follow(run);
    assert.equal(inputLayers.open, true);

    input.hostDisconnected();
    assert.equal(inputLayers.open, false);
  });

  test("skips the run when its input layer is dismissed", async(t) => {
    const { run } = await follow(t);
    inputLayers.dismissAll();

    assert.equal(run.state, "skipped");
  });
});
