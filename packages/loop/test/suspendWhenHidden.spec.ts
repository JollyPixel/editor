// Import Node.js Dependencies
import {
  afterEach,
  beforeEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  GameLoop,
  ManualFrameSource,
  suspendWhenHidden
} from "../src/index.ts";

// CONSTANTS
const kTarget = Object.create(null) as Element;

class FakeObserver {
  static active = new Map<string, FakeObserver>();

  readonly notify: (entries: unknown[]) => void;

  constructor(
    notify: (entries: unknown[]) => void
  ) {
    this.notify = notify;
  }

  observe(
    target: Element
  ): void {
    assert.equal(target, kTarget);
    FakeObserver.active.set(this.constructor.name, this);
  }

  disconnect(): void {
    FakeObserver.active.delete(this.constructor.name);
  }
}

function show(
  ...states: boolean[]
): void {
  FakeObserver.active.get("IntersectionObserver")?.notify(
    states.map((isIntersecting) => {
      return { isIntersecting };
    })
  );
}

function resize(
  width: number,
  height: number
): void {
  FakeObserver.active.get("ResizeObserver")?.notify([
    { contentRect: { width, height } }
  ]);
}

describe("Loop.suspendWhenHidden", () => {
  const { IntersectionObserver, ResizeObserver } = globalThis;
  let loop: GameLoop;
  let session: AbortController;

  beforeEach(() => {
    Object.assign(globalThis, {
      IntersectionObserver: class IntersectionObserver extends FakeObserver {},
      ResizeObserver: class ResizeObserver extends FakeObserver {}
    });
    loop = new GameLoop({ source: new ManualFrameSource() });
    session = new AbortController();
    suspendWhenHidden(loop, kTarget, session.signal);
  });

  afterEach(() => {
    session.abort();
    Object.assign(globalThis, { IntersectionObserver, ResizeObserver });
  });

  test("runs the loop only while the target is on screen and has a size", () => {
    loop.start();

    show(true, false);
    assert.equal(loop.running, false);
    show(false, true);
    assert.equal(loop.running, true);

    for (const [width, height] of [[0, 480], [640, 0]]) {
      resize(width, height);
      assert.equal(loop.running, false, `${width}x${height}`);
      show(true);
      assert.equal(loop.running, false, `${width}x${height}, on screen`);
      resize(640, 480);
      assert.equal(loop.running, true);
    }
  });

  test("keeps the loop paused, unless it is resumed while hidden", () => {
    loop.timeScale = 0.5;
    loop.start().pause();

    show(false);
    show(true);
    assert.deepEqual([loop.running, loop.paused, loop.scheduler.timeScale], [true, true, 0]);

    show(false);
    loop.resume();
    show(true);
    assert.deepEqual([loop.running, loop.paused, loop.scheduler.timeScale], [true, false, 0.5]);

    show(false);
    loop.pause();
    show(true);
    assert.deepEqual([loop.running, loop.paused], [true, true]);
  });

  test("never starts a loop that was stopped by its owner", () => {
    show(false);
    show(true);

    assert.equal(loop.running, false);
  });

  test("leaves a loop restarted by its owner while hidden alone", () => {
    loop.start();
    show(false);
    loop.start();
    show(true);
    assert.equal(loop.running, true);

    loop.stop();
    show(true);
    assert.equal(loop.running, false);
  });

  test("stops observing the target and the loop once aborted", () => {
    assert.equal(FakeObserver.active.size, 2);
    assert.equal(loop.listenerCount("start"), 1);

    session.abort();

    assert.equal(FakeObserver.active.size, 0);
    assert.equal(loop.listenerCount("start"), 0);
  });
});
