// Import Node.js Dependencies
import { describe, test } from "node:test";
import { setImmediate } from "node:timers/promises";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { once } from "@openally/emitt";

// Import Internal Dependencies
import {
  UnknownStepError,
  type RunOutcome,
  type Tour,
  type TourStepOptions
} from "#src/index.ts";
import {
  TourRun,
  type TourRunOptions
} from "#src/tour/TourRun.ts";
import {
  fail,
  step,
  tour
} from "../helpers/definitions.ts";

function start(
  steps?: TourStepOptions[],
  options: TourRunOptions = {},
  log: string[] = []
) {
  const warnings: string[] = [];
  const run = new TourRun(tour(steps), {
    warn: (message) => warnings.push(message),
    ...options
  });
  run.on("step", (shown) => log.push(`step ${shown.id}`));
  run.on("end", (outcome) => log.push(`end ${outcome}`));

  return {
    run,
    log,
    warnings
  };
}

function tracked(
  id: string,
  log: string[]
): TourStepOptions {
  return step(id, {
    enter: () => {
      log.push(`enter ${id}`);

      return () => log.push(`cleanup ${id}`);
    }
  });
}

describe("TourRun", () => {
  test("starts at the first step, or at the one it is given", async() => {
    const { run, log } = start();
    await once(run, "step");
    assert.equal(run.step.id, "one");
    assert.deepEqual(log, ["step one"]);

    const { run: second } = start(undefined, { at: "two" });
    await once(second, "step");
    assert.equal(second.index, 1);

    assert.throws(() => start(undefined, { at: "missing" }), UnknownStepError);
  });

  test("cleans up the step it leaves before entering the next, until it finishes", async() => {
    const log: string[] = [];
    const { run } = start([tracked("one", log), tracked("two", log)], {}, log);
    await run.back();
    await run.next();
    await run.back();
    await run.next();
    await run.next();
    assert.equal(run.state, "finished");

    await run.next();
    await run.back();
    run.skip();
    await setImmediate();
    assert.deepEqual(log, [
      "enter one", "step one",
      "cleanup one", "enter two", "step two",
      "cleanup two", "enter one", "step one",
      "cleanup one", "enter two", "step two",
      "cleanup two", "end finished"
    ]);
  });

  test("cleans up a skipped tour once, and never enters one skipped right after creation", async() => {
    const log: string[] = [];
    const { run } = start([tracked("one", log)], {}, log);
    await once(run, "step");
    run.skip();
    run.interrupt();
    await run.next();
    assert.equal(run.state, "skipped");
    assert.deepEqual(log.splice(0), ["enter one", "step one", "cleanup one", "end skipped"]);

    const { run: unseen } = start([tracked("one", log)], {}, log);
    unseen.skip();
    await once(unseen, "end");
    assert.deepEqual(log, ["end skipped"]);
  });

  test("queues moves made while enter is pending, and is shown only once entered", async() => {
    const pending = Promise.withResolvers<void>();
    const { run, log } = start([
      step("one"),
      step("two", { enter: () => pending.promise }),
      step("three")
    ]);
    assert.equal(run.shown, false);
    await once(run, "step");
    assert.equal(run.shown, true);

    const moves = [run.next(), run.next()];
    await setImmediate();
    assert.equal(run.step.id, "two");
    assert.equal(run.shown, false);

    pending.resolve();
    await Promise.all(moves);
    assert.equal(run.shown, true);
    assert.deepEqual(log, ["step one", "step two", "step three"]);
  });

  test("aborts a pending enter on skip and still runs its late cleanup", async() => {
    const pending = Promise.withResolvers<() => void>();
    const entered = Promise.withResolvers<AbortSignal>();
    const { run, log } = start([
      step("one", {
        enter: ({ signal }) => {
          entered.resolve(signal);

          return pending.promise;
        }
      })
    ]);
    const signal = await entered.promise;
    run.skip();
    assert.equal(signal.aborted, true);

    pending.resolve(() => log.push("cleanup"));
    await once(run, "end");
    assert.deepEqual(log, ["cleanup", "end skipped"]);
  });

  test("finishes into its follow-up only from a last step that waits for nothing", async() => {
    const followUp = tour(undefined, { id: "test.next" });
    const { run } = start([step("one"), step("two")], { followUp });
    const ends: Array<[RunOutcome, Tour | null]> = [];
    run.on("end", (outcome, chosen) => ends.push([outcome, chosen]));
    await run.startFollowUp();
    assert.equal(run.state, "running");

    await run.next();
    await run.startFollowUp();
    assert.deepEqual(ends, [["finished", followUp]]);

    const { promise } = Promise.withResolvers<void>();
    const { run: waiting } = start([step("place", { until: () => promise })], { followUp });
    await waiting.startFollowUp();
    assert.equal(waiting.offeredFollowUp, null);
    assert.equal(waiting.state, "running");
  });

  test("leaves conditional steps out of the moves and the count, checking them on every move", async() => {
    let ready = false;
    const { run, log } = start([
      step("one"),
      step("two", { when: () => ready }),
      step("three"),
      step("four", { when: () => false })
    ]);
    await once(run, "step");
    assert.deepEqual([run.position, run.count, run.first, run.last], [1, 2, true, false]);

    await run.next();
    assert.deepEqual([run.position, run.count, run.first, run.last], [2, 2, false, true]);

    await run.back();
    ready = true;
    await run.next();
    assert.deepEqual([run.position, run.count, run.first, run.last], [2, 3, false, false]);

    await run.next();
    await run.next();
    assert.deepEqual(log, ["step one", "step three", "step one", "step two", "step three", "end finished"]);
  });

  const failing: Array<[string, Partial<TourStepOptions>]> = [
    ["when", { when: fail }],
    ["enter", { enter: fail }],
    ["cleanup", { enter: () => fail }]
  ];
  for (const [hook, options] of failing) {
    test(`warns and goes on when ${hook} throws`, async() => {
      const { run, log, warnings } = start([step("one", options), step("two")]);
      await run.next();

      assert.deepEqual(log, ["step one", "step two"]);
      assert.deepEqual(warnings, [`Tour "test.tour" step "one": ${hook} failed, lost`]);
    });
  }

  test("advances once until settles, warning when it rejects", async() => {
    const placed = Promise.withResolvers<void>();
    const { run, log, warnings } = start([
      step("place", { until: () => placed.promise }),
      step("paint", { until: () => Promise.reject(new Error("lost")) }),
      step("done")
    ]);
    await once(run, "step");
    await setImmediate();
    assert.equal(run.step.id, "place");

    placed.resolve();
    await setImmediate();
    assert.deepEqual(log, ["step place", "step paint", "step done"]);
    assert.deepEqual(warnings, ["Tour \"test.tour\" step \"paint\": until failed, lost"]);
  });

  test("aborts until when the step is left and ignores its late result", async() => {
    const pending = Promise.withResolvers<void>();
    const signals: AbortSignal[] = [];
    const { run, warnings } = start([
      step("intro"),
      step("place", {
        until: ({ signal }) => {
          signals.push(signal);

          return pending.promise;
        }
      }),
      step("done")
    ], { at: "place" });
    await once(run, "step");
    await run.back();
    pending.reject(new Error("lost"));
    await setImmediate();

    assert.deepEqual(signals.map(({ aborted }) => aborted), [true]);
    assert.equal(run.step.id, "intro");
    assert.deepEqual(warnings, []);
  });
});
