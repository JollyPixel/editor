// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { once } from "@openally/emitt";
import { MemoryStorageAdapter } from "@jolly-pixel/ui";

// Import Internal Dependencies
import {
  Lantern,
  type Tour,
  type Welcome,
  type WelcomePath
} from "#src/index.ts";
import {
  step,
  tour
} from "./helpers/tours.ts";
import {
  path,
  welcome
} from "./helpers/welcomes.ts";

interface Ask {
  welcome: Welcome;
  signal: AbortSignal;
  answer: (path: WelcomePath | null) => void;
}

interface Page {
  lantern: Lantern;
  asks: Ask[];
  suggested: Tour[];
  warnings: string[];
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
  options: { autoStart?: boolean; storage?: MemoryStorageAdapter; } = {}
): Page {
  const asks: Ask[] = [];
  const suggested: Tour[] = [];
  const warnings: string[] = [];
  const lantern = new Lantern({
    storage: options.storage ?? new MemoryStorageAdapter(),
    autoStart: options.autoStart,
    warn: (message) => warnings.push(message),
    suggest: (suggestion) => suggested.push(suggestion),
    presentWelcome: (shown, signal) => new Promise((resolve) => {
      asks.push({
        welcome: shown,
        signal,
        answer: resolve
      });
    })
  });
  for (const registered of [kBasics, kBrushes, kLayers]) {
    lantern.register(registered);
  }

  return {
    lantern,
    asks,
    suggested,
    warnings
  };
}

async function choose(
  context: Page,
  pathId: string
): Promise<void> {
  const ask = context.asks.at(-1);
  assert.ok(ask);
  ask.answer(ask.welcome.path(pathId));
  await Promise.resolve();
  await Promise.resolve();
}

describe("Lantern welcome", () => {
  test("shows an unanswered welcome when it greets", () => {
    const context = page();
    context.lantern.greet(kWelcome);

    assert.equal(context.lantern.greeting, kWelcome);
    assert.deepEqual(context.asks.map((ask) => ask.welcome), [kWelcome]);
  });

  test("records the chosen path and starts its first tour", async() => {
    const context = page();
    context.lantern.greet(kWelcome);
    await choose(context, "full");

    assert.equal(context.lantern.seen.path(kWelcome)?.id, "full");
    assert.equal(context.lantern.current?.tour, kBasics);
    assert.equal(context.lantern.current?.followUp, kBrushes);
  });

  test("offers no tour after the welcome is closed unanswered", async() => {
    const context = page();
    context.lantern.greet(kWelcome);
    context.asks[0].answer(null);
    await Promise.resolve();

    assert.equal(context.lantern.seen.path(kWelcome), null);
    assert.equal(context.lantern.offer(kLayers), null);
    assert.deepEqual(context.suggested, []);
  });

  test("mutes offers for a path without tours and suggests each offered tour once", async() => {
    const context = page();
    context.lantern.greet(kWelcome);
    await choose(context, "explore");

    assert.equal(context.lantern.current, null);
    assert.equal(context.lantern.seen.muted, true);
    assert.equal(context.lantern.offer(kLayers), null);
    assert.equal(context.lantern.offer(kLayers), null);
    assert.deepEqual(context.suggested, [kLayers]);
  });

  test("unmutes offers once a path with tours is chosen", async() => {
    const context = page();
    context.lantern.seen.mute();
    context.lantern.greet(kWelcome);
    await choose(context, "quick");

    assert.equal(context.lantern.seen.muted, false);
  });

  test("offers the next unseen tour of an answered path instead of the welcome", () => {
    const storage = new MemoryStorageAdapter();
    const context = page({ storage });
    const fullPath = kWelcome.path("full");
    assert.ok(fullPath);
    context.lantern.seen.choose(kWelcome, fullPath);
    context.lantern.seen.record(kBasics);

    context.lantern.greet(kWelcome);

    assert.deepEqual(context.asks, []);
    assert.equal(context.lantern.current?.tour, kBrushes);
  });

  test("offers only tours of the chosen course as follow-ups", async() => {
    const context = page();
    context.lantern.greet(kWelcome);
    await choose(context, "quick");

    assert.equal(context.lantern.current?.followUp, null);
    assert.equal(context.lantern.start(kLayers).followUp, null);
  });

  test("starts the next course tour when the run finishes into it", async() => {
    const context = page();
    context.lantern.greet(kWelcome);
    await choose(context, "full");
    assert.ok(context.lantern.current);
    await context.lantern.current.startFollowUp();

    assert.equal(context.lantern.seen.has(kBasics), true);
    assert.equal(context.lantern.current?.tour, kBrushes);
    assert.equal(context.lantern.current?.followUp, null);
  });

  test("greets without showing the welcome when autoStart is off", async() => {
    const context = page({ autoStart: false });
    context.lantern.greet(kWelcome);
    assert.deepEqual(context.asks, []);

    const shown = context.lantern.showWelcome();
    await choose(context, "quick");

    assert.equal((await shown)?.id, "quick");
  });

  test("closes the pending welcome and stops gating offers once released", () => {
    const context = page();
    const release = context.lantern.greet(kWelcome);
    release();

    assert.equal(context.asks[0].signal.aborted, true);
    assert.equal(context.lantern.greeting, null);
    assert.equal(context.lantern.offer(kLayers)?.tour, kLayers);
  });

  test("interrupts the running tour to show the welcome again", async() => {
    const context = page({ autoStart: false });
    context.lantern.greet(kWelcome);
    const run = context.lantern.start(kLayers);
    void context.lantern.showWelcome();
    const [outcome] = await once(run, "end");

    assert.equal(outcome, "interrupted");
    assert.equal(context.asks.length, 1);
  });

  test("warns and records nothing when the welcome fails to show", async() => {
    const warnings: string[] = [];
    const lantern = new Lantern({
      storage: new MemoryStorageAdapter(),
      autoStart: false,
      warn: (message) => warnings.push(message),
      presentWelcome: () => Promise.reject(new Error("no dialog"))
    });
    lantern.greet(kWelcome);

    assert.equal(await lantern.showWelcome(), null);
    assert.equal(lantern.seen.path(kWelcome), null);
    assert.deepEqual(warnings, ["The welcome \"test.welcome\" failed to show: no dialog"]);
  });

  test("warns when it greets without a presentWelcome option", async() => {
    const warnings: string[] = [];
    const lantern = new Lantern({
      storage: new MemoryStorageAdapter(),
      autoStart: false,
      warn: (message) => warnings.push(message)
    });
    lantern.greet(kWelcome);

    assert.equal(await lantern.showWelcome(), null);
    assert.deepEqual(warnings, ["The welcome \"test.welcome\" has no presentWelcome option to show it"]);
  });

  test("reset forgets the tours, the mute and the chosen path", async() => {
    const context = page();
    context.lantern.greet(kWelcome);
    await choose(context, "explore");
    context.lantern.seen.record(kBasics);
    let changes = 0;
    context.lantern.on("change", () => changes++);

    context.lantern.reset();

    assert.equal(context.lantern.seen.has(kBasics), false);
    assert.equal(context.lantern.seen.muted, false);
    assert.equal(context.lantern.seen.path(kWelcome), null);
    assert.equal(changes, 1);
  });
});
