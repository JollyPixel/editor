// Import Node.js Dependencies
import {
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  FrameScheduler,
  GameLoop,
  ManualFrameSource
} from "@jolly-pixel/loop";

// Import Internal Dependencies
import type { WorldEvents } from "../../src/systems/World.ts";
import {
  HeadlessWorld,
  type HeadlessWorldOptions
} from "../../src/systems/HeadlessWorld.ts";
import { createCaptureLogger } from "../helpers/captureLogger.ts";

// CONSTANTS
const kStep = 1 / 60;

function createWorld(
  options: HeadlessWorldOptions = {}
) {
  const order: string[] = [];
  const alphas: number[] = [];
  function record(name: string) {
    return (...args: unknown[]) => void order.push([name, ...args].join(" "));
  }
  const input = {
    exited: false,
    connect: record("connect"),
    disconnect: record("disconnect"),
    sample: record("sample"),
    publish: record("publish")
  };
  const world = new HeadlessWorld({ input: input as any, ...options });
  const { sceneManager, renderer } = world;
  for (const name of ["awake", "beginFrame", "fixedUpdate", "endFrame"] as const) {
    mock.method(sceneManager, name, record(name));
  }
  mock.method(sceneManager, "update", (deltaTime: number, alpha = Number.NaN) => {
    order.push(`update ${deltaTime}`);
    alphas.push(alpha);
  });
  mock.method(renderer, "draw", (graph: unknown) => {
    order.push(graph === sceneManager.graph ? "draw" : "draw another graph");
  });
  for (const name of ["clear", "observeResize", "unobserveResize", "dispose"] as const) {
    mock.method(renderer, name, record(name));
  }
  for (const name of [
    "beforeFixedUpdate", "afterFixedUpdate", "beforeUpdate", "afterUpdate", "invalidate"
  ] satisfies (keyof WorldEvents)[]) {
    world.on(name, record(name));
  }
  const scheduler = new FrameScheduler();
  let now = 0;

  return {
    world,
    input,
    scheduler,
    order,
    alphas,
    tick(
      deltaMs = 0
    ): boolean {
      order.length = 0;
      now += deltaMs;

      return world.tick(scheduler.advance(now));
    }
  };
}

describe("Systems.World tick", () => {
  test("samples once, then runs each fixed step and the rendered update in order, in seconds", () => {
    const { world, order, alphas, tick } = createWorld();
    world.start();
    tick();
    assert.equal(tick(40), false);
    const steps = [0, 1].flatMap((index) => [
      "publish step",
      `beforeFixedUpdate ${kStep}`,
      `fixedUpdate ${kStep} ${index}`,
      `afterFixedUpdate ${kStep}`
    ]);
    assert.deepEqual(order, [
      "beginFrame",
      "sample",
      ...steps,
      "publish frame",
      "beforeUpdate 0.04",
      "update 0.04",
      "draw",
      "afterUpdate 0.04",
      "endFrame"
    ]);
    assert.ok(Math.abs(alphas[1] - 0.9) < 1e-9, `alpha was ${alphas[1]}`);
  });

  test("keeps input pending for the next step on a frame that runs no step", () => {
    const { world, order, tick } = createWorld();
    world.start();
    tick();
    tick(1000 / 144);
    assert.deepEqual(order.slice(0, 3), ["beginFrame", "sample", "publish frame"]);
  });

  test("keeps stepping but stops drawing on a capped frame, whose time the next one carries", () => {
    const { world, scheduler, order, tick } = createWorld();
    scheduler.maxFps = 30;
    world.start();
    tick();
    tick(20);
    assert.ok(order.includes(`fixedUpdate ${kStep} 0`));
    assert.equal(order.some((call) => /^(update|draw|publish frame)/.test(call)), false);
    tick(20);
    assert.ok(order.includes("update 0.04"));
    const { delta, unscaledDelta, elapsed, unscaledElapsed } = world.time;
    assert.deepEqual([delta, unscaledDelta, elapsed, unscaledElapsed], [0.04, 0.04, 0.04, 0.04]);
  });

  test("runs between start and stop only, and clears once the input exits", () => {
    const { world, input, order, tick } = createWorld();
    assert.equal(tick(20), false);
    assert.deepEqual(order, []);
    world.start();
    assert.equal(world.running, true);
    input.exited = true;
    assert.equal(tick(20), true);
    assert.deepEqual(order.slice(-2), ["endFrame", "clear"]);
    world.stop();
    assert.equal(world.running, false);
    assert.equal(tick(20), false);
    assert.deepEqual(order, []);
    world.start();
    assert.equal(tick(20), false);
    assert.equal(order.at(-1), "endFrame");
  });

  test("connects its devices, then stops and disconnects before releasing the renderer", () => {
    const { world, order, tick } = createWorld();
    world.connect().start();
    assert.deepEqual(order, ["connect", "observeResize", "awake"]);
    order.length = 0;
    world.dispose();
    assert.deepEqual(order, ["disconnect", "unobserveResize", "dispose"]);
    tick(20);
    assert.deepEqual(order, []);
  });
});

describe("Systems.World time", () => {
  test("splits scaled game time from wall-clock time, clamped alike", () => {
    const cases: [timeScale: number, frame: number, delta: number, unscaled: number][] = [
      [0.5, 40, 0.02, 0.04],
      [0, 20, 0, 0.02],
      [1, 10_000, 0.25, 0.25]
    ];
    for (const [timeScale, frame, delta, unscaled] of cases) {
      const { world, scheduler, tick } = createWorld();
      scheduler.timeScale = timeScale;
      world.start();
      tick();
      tick(frame);
      tick(frame);
      const { time } = world;
      assert.deepEqual([time.delta, time.unscaledDelta], [delta, unscaled]);
      assert.deepEqual([time.elapsed, time.unscaledElapsed], [2 * delta, 2 * unscaled]);
    }
  });

  test("advances fixedElapsed once per completed step", () => {
    const { world, tick } = createWorld();
    const seen: number[] = [];
    world.on("beforeFixedUpdate", () => seen.push(world.time.fixedElapsed));
    world.on("beforeUpdate", () => seen.push(world.time.delta));
    world.start();
    tick();
    tick(50);
    assert.deepEqual(seen, [0, 0, kStep, 2 * kStep, 0.05]);
    assert.equal(world.time.fixedElapsed, 3 * kStep);
  });

  test("fires timers on game time and keeps animating while one is pending", () => {
    const { world, scheduler, tick } = createWorld();
    const fired: number[] = [];
    world.timers.schedule(0.05, () => fired.push(world.time.elapsed));
    scheduler.timeScale = 0.5;
    world.start();
    tick();
    tick(80);
    assert.deepEqual(fired, []);
    assert.equal(world.animating, true);
    tick(40);
    assert.deepEqual(fired, [0.06]);
    assert.equal(world.animating, false);
  });
});

describe("Systems.World", () => {
  test("requests a frame for each keep-alive, and animates while any of them holds", () => {
    const { world, order } = createWorld();
    let first = false;
    let second = false;
    world.invalidate();
    world.keepAlive(() => first);
    const release = world.keepAlive(() => second);
    assert.deepEqual(order, ["invalidate", "invalidate", "invalidate"]);
    assert.equal(world.animating, false);
    second = true;
    assert.equal(world.animating, true);
    release();
    assert.equal(world.animating, false);
    first = true;
    assert.equal(world.animating, true);
  });

  test("gives the loop its runtime set, and throws without one", () => {
    const { world } = createWorld();
    assert.throws(() => world.loop, /No game loop drives this world/);
    const loop = new GameLoop({ source: new ManualFrameSource() });
    world.loop = loop;
    assert.strictEqual(world.loop, loop);
  });

  test("logs through the logger it is given, else writes everything in debug only", () => {
    const { logger, logs } = createCaptureLogger();
    const host = logger.child({ namespace: "host" });
    const { world } = createWorld({ logger: host });
    world.start();
    assert.equal(world.logger, host);
    assert.deepEqual(logs, [["[DEBUG] [host.ecs.world] Starting world"]]);
    for (const debug of [true, false]) {
      const { world: { logger: own } } = createWorld({ debug });
      assert.equal(own.isLevelEnabled("trace"), debug);
      assert.equal(own.isNamespaceEnabled(), debug);
    }
  });
});
