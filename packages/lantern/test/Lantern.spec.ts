// Import Node.js Dependencies
import { describe, test } from "node:test";
import { setImmediate } from "node:timers/promises";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { once } from "@openally/emitt";
import { MemoryStorageAdapter } from "@jolly-pixel/ui";

// Import Internal Dependencies
import {
  Lantern,
  UnknownTourError,
  type LanternOptions,
  type RunOutcome,
  type Tour,
  type TourRun,
  type Welcome,
  type WelcomePath
} from "#src/index.ts";
import {
  path,
  step,
  tour,
  welcome
} from "./helpers/definitions.ts";

interface Ask {
  welcome: Welcome;
  signal: AbortSignal;
  answer: (path: WelcomePath | null) => void;
}

// CONSTANTS
const kBasics = tour([step("camera")], { id: "editor.basics" });
const kBrushes = tour([step("brush")], { id: "editor.brushes" });
const kLayers = tour([step("layers")], { id: "editor.layers" });
const kWelcome = welcome([
  path("explore"),
  path("quick", [kBasics]),
  path("full", [kBasics, kBrushes])
]);

function page(
  options: Partial<LanternOptions> = {}
) {
  const presented: TourRun[] = [];
  const asks: Ask[] = [];
  const suggested: Tour[] = [];
  const warnings: string[] = [];
  const lantern = new Lantern({
    storage: new MemoryStorageAdapter(),
    present: (run) => presented.push(run),
    presentWelcome: (shown, signal) => new Promise((resolve) => {
      asks.push({
        welcome: shown,
        signal,
        answer: resolve
      });
    }),
    suggest: (suggestion) => suggested.push(suggestion),
    warn: (message) => warnings.push(message),
    ...options
  });
  const [releaseBasics] = [kBasics, kBrushes, kLayers].map((registered) => lantern.register(registered));

  return {
    lantern,
    presented,
    asks,
    suggested,
    warnings,
    releaseBasics,
    async choose(pathId: string): Promise<void> {
      asks.at(-1)?.answer(kWelcome.path(pathId));
      await setImmediate();
    }
  };
}

describe("Lantern", () => {
  test("lists tours in registration order, until their own registration is released", (t) => {
    const { lantern, releaseBasics } = page();
    const changed = t.mock.fn();
    lantern.on("change", changed);
    const replaced = tour([step("other")], { id: kBasics.id });
    assert.deepEqual([...lantern], [kBasics, kBrushes, kLayers]);
    assert.equal(lantern.size, 3);

    const release = lantern.register(replaced);
    releaseBasics();
    assert.equal(lantern.tour(kBasics.id), replaced);
    assert.equal(changed.mock.callCount(), 1);

    release();
    assert.equal(changed.mock.callCount(), 2);
    assert.throws(() => lantern.tour(kBasics.id), UnknownTourError);
  });

  const endings: Array<[
    string,
    (context: ReturnType<typeof page>, run: TourRun) => unknown,
    RunOutcome,
    Tour | null
  ]> = [
    ["finished", (_, run) => run.next(), "finished", null],
    ["skipped", (_, run) => run.skip(), "skipped", null],
    ["interrupted from outside", (_, run) => run.interrupt(), "interrupted", null],
    ["replaced by another tour", ({ lantern }) => lantern.start(kBrushes), "interrupted", kBrushes],
    ["skipped right before another starts", ({ lantern }, run) => {
      run.skip();
      lantern.start(kBrushes);
    }, "skipped", kBrushes],
    ["released", ({ releaseBasics }) => releaseBasics(), "interrupted", null],
    ["covered by the welcome", ({ lantern }) => lantern.greet(kWelcome), "interrupted", null]
  ];
  for (const [name, end, expected, next] of endings) {
    test(`ends a started tour as ${expected} once ${name}`, async() => {
      const context = page();
      const { lantern, presented } = context;
      const run = lantern.start(kBasics);
      assert.deepEqual(presented, [run]);
      assert.equal(lantern.current, run);

      const ended = once(run, "end");
      end(context, run);
      const [outcome] = await ended;

      assert.equal(outcome, expected);
      assert.equal(lantern.seen.has(kBasics), expected !== "interrupted");
      assert.equal(lantern.current?.tour ?? null, next);
      assert.equal(lantern.seen.muted, false);
    });
  }

  test("offers unseen tours until one is skipped, then suggests each of them once", async() => {
    const { lantern, suggested } = page();
    await lantern.offer(kBasics)?.next();
    assert.equal(lantern.offer(kBasics), null, "already seen");

    const run = lantern.offer(kBrushes);
    assert.equal(run?.tour, kBrushes);
    run.skip();
    await once(run, "end");

    assert.equal(lantern.seen.muted, true);
    for (const offered of [kBrushes, kLayers, kLayers]) {
      assert.equal(lantern.offer(offered), null);
    }
    assert.deepEqual(suggested, [kLayers]);
    assert.equal(lantern.start(kLayers).tour, kLayers);
  });

  test("offers nothing while a tour runs, for an unregistered tour, or without autoStart", () => {
    const { lantern } = page();
    assert.equal(lantern.offer(tour(undefined, { id: kBasics.id })), null, "unregistered");
    lantern.start(kBrushes);

    assert.equal(lantern.offer(kBasics), null, "running");
    assert.equal(page({ autoStart: false }).lantern.offer(kBasics), null, "autoStart");
  });

  test("dispose closes the welcome, interrupts the run and drops tours and listeners", async(t) => {
    const { lantern, asks } = page();
    const changed = t.mock.fn();
    lantern.on("change", changed);
    lantern.greet(kWelcome);
    const run = lantern.start(kBasics);
    changed.mock.resetCalls();
    lantern.dispose();
    lantern.register(kBasics);

    assert.equal(run.state, "interrupted");
    assert.equal(asks[0].signal.aborted, true);
    assert.deepEqual([lantern.current, lantern.greeting, lantern.size], [null, null, 1]);
    assert.equal(changed.mock.callCount(), 0);
  });
});

describe("Lantern welcome", () => {
  test("asks for a path, unmutes offers and chains the tours of that path only", async() => {
    const { lantern, asks, choose } = page();
    lantern.seen.mute();
    lantern.greet(kWelcome);
    assert.equal(lantern.greeting, kWelcome);
    assert.deepEqual(asks.map((ask) => ask.welcome), [kWelcome]);

    await choose("full");
    assert.equal(lantern.seen.path(kWelcome)?.id, "full");
    assert.equal(lantern.seen.muted, false);
    assert.equal(lantern.current?.tour, kBasics);
    assert.equal(lantern.current.followUp, kBrushes);

    await lantern.current.startFollowUp();
    assert.equal(lantern.seen.has(kBasics), true);
    assert.equal(lantern.current?.tour, kBrushes);
    assert.equal(lantern.current.followUp, null);
    assert.equal(lantern.start(kLayers).followUp, null, "outside the course");
  });

  test("offers no tour while the welcome is unanswered, even once closed", async() => {
    const { lantern, asks, suggested } = page();
    const release = lantern.greet(kWelcome);
    asks[0].answer(null);
    await setImmediate();

    assert.equal(lantern.seen.path(kWelcome), null);
    assert.equal(lantern.offer(kLayers), null);
    assert.deepEqual(suggested, []);

    release();
    assert.equal(lantern.offer(kLayers)?.tour, kLayers);
  });

  test("closes a pending welcome once it is released or shown again", async(t) => {
    const { lantern, asks, choose } = page();
    const release = lantern.greet(kWelcome);
    const shown = lantern.showWelcome();
    assert.deepEqual(asks.map(({ signal }) => signal.aborted), [true, false]);

    release();
    assert.equal(asks[1].signal.aborted, true);
    assert.equal(lantern.greeting, null);

    const changed = t.mock.fn();
    lantern.on("change", changed);
    release();
    assert.equal(changed.mock.callCount(), 0);

    await choose("full");
    assert.equal(await shown, null);
    assert.equal(lantern.seen.path(kWelcome), null);
    assert.equal(await lantern.showWelcome(), null, "nothing to show");
  });

  test("mutes offers for a path without tours, until reset forgets everything", async(t) => {
    const { lantern, choose } = page();
    lantern.greet(kWelcome);
    await choose("explore");
    lantern.seen.record(kBasics);
    assert.equal(lantern.current, null);
    assert.equal(lantern.seen.muted, true);

    const changed = t.mock.fn();
    lantern.on("change", changed);
    lantern.reset();

    assert.equal(lantern.seen.has(kBasics), false);
    assert.equal(lantern.seen.muted, false);
    assert.equal(lantern.seen.path(kWelcome), null);
    assert.equal(changed.mock.callCount(), 1);
  });

  test("offers the next unseen tour of an answered path instead of the welcome", () => {
    const { lantern, asks } = page();
    lantern.seen.choose(kWelcome, kWelcome.paths[2]);
    lantern.seen.record(kBasics);
    lantern.greet(kWelcome);

    assert.deepEqual(asks, []);
    assert.equal(lantern.current?.tour, kBrushes);
  });

  test("without autoStart, shows the welcome on demand and replays a path already seen", async() => {
    const { lantern, asks, choose } = page({ autoStart: false });
    lantern.seen.record(kBasics);
    lantern.greet(kWelcome);
    assert.deepEqual(asks, []);

    const shown = lantern.showWelcome();
    await choose("quick");

    assert.equal((await shown)?.id, "quick");
    assert.equal(lantern.current?.tour, kBasics);
  });

  test("warns and records nothing when the welcome fails to show", async() => {
    const { lantern, warnings } = page({
      autoStart: false,
      presentWelcome: () => Promise.reject(new Error("no dialog"))
    });
    lantern.greet(kWelcome);

    assert.equal(await lantern.showWelcome(), null);
    assert.equal(lantern.seen.path(kWelcome), null);
    assert.deepEqual(warnings, ["The welcome \"test.welcome\" failed to show: no dialog"]);
  });

  test("warns on the console when no option shows the welcome", async(t) => {
    const warn = t.mock.method(console, "warn", () => undefined);
    const lantern = new Lantern({ storage: new MemoryStorageAdapter() });
    lantern.greet(kWelcome);
    await setImmediate();

    assert.deepEqual(warn.mock.calls.map((call) => call.arguments), [
      ["The welcome \"test.welcome\" has no presentWelcome option to show it"]
    ]);
    assert.equal(lantern.start(kBasics).tour, kBasics);
  });
});
