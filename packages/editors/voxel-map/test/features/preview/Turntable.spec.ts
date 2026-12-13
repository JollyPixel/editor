// Import Node.js Dependencies
import {
  describe,
  it,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { Turntable } from "../../../src/features/preview/Turntable.ts";
import type { PreviewStage } from "../../../src/features/preview/PreviewStage.ts";
import { FakeFrames } from "../../helpers/frames.ts";

class FakeIntersectionObserver {
  static last: FakeIntersectionObserver | null = null;

  readonly #callback: (entries: Array<{ isIntersecting: boolean; }>) => void;

  constructor(
    callback: (entries: Array<{ isIntersecting: boolean; }>) => void
  ) {
    this.#callback = callback;
    FakeIntersectionObserver.last = this;
  }

  observe(): void {
    return void 0;
  }

  disconnect(): void {
    return void 0;
  }

  show(
    isIntersecting: boolean
  ): void {
    this.#callback([{ isIntersecting }]);
  }
}

class FakeResizeObserver {
  observe(): void {
    return void 0;
  }

  disconnect(): void {
    return void 0;
  }
}

class CountingTurntable extends Turntable {
  draws = 0;
  busyDraws = 0;
  changed = false;
  readonly elapsed: number[] = [];

  protected override poll(): boolean {
    return this.changed;
  }

  protected override refresh(
    elapsedMs: number
  ): void {
    this.elapsed.push(elapsedMs);
  }

  protected override draw(): boolean {
    this.draws++;
    if (this.busyDraws === 0) {
      return false;
    }
    this.busyDraws--;

    return true;
  }
}

function createTurntable(
  t: TestContext
) {
  const { IntersectionObserver, ResizeObserver } = globalThis;
  Object.assign(globalThis, {
    IntersectionObserver: FakeIntersectionObserver,
    ResizeObserver: FakeResizeObserver
  });
  t.after(() => {
    Object.assign(globalThis, {
      IntersectionObserver,
      ResizeObserver
    });
  });
  const turntable = new CountingTurntable(
    document.createElement("div"),
    {} as PreviewStage
  );
  t.after(() => turntable.dispose());
  const frames = new FakeFrames(t);

  assert.ok(FakeIntersectionObserver.last);

  return {
    frames,
    turntable,
    visibility: FakeIntersectionObserver.last
  };
}

describe("Turntable", () => {
  it("draws once when it becomes visible, then stays idle", (t) => {
    const { frames, turntable, visibility } = createTurntable(t);
    assert.equal(frames.length, 0);

    visibility.show(true);
    frames.run();

    assert.equal(turntable.draws, 1);
    assert.equal(frames.length, 0);
  });

  it("keeps drawing while a draw reports more work", (t) => {
    const { frames, turntable, visibility } = createTurntable(t);
    turntable.busyDraws = 2;

    visibility.show(true);
    frames.run();
    frames.run();
    frames.run();

    assert.equal(turntable.draws, 3);
    assert.equal(frames.length, 0);
  });

  it("requests one frame however many times it is woken", (t) => {
    const { frames, turntable, visibility } = createTurntable(t);
    visibility.show(true);
    frames.run();

    turntable.wake();
    turntable.wake();

    assert.equal(frames.length, 1);
  });

  it("ignores wakes while hidden or disposed", (t) => {
    const { frames, turntable, visibility } = createTurntable(t);
    turntable.wake();
    assert.equal(frames.length, 0);

    visibility.show(true);
    visibility.show(false);
    assert.equal(frames.length, 0);

    visibility.show(true);
    turntable.dispose();
    turntable.wake();
    assert.equal(frames.length, 0);
  });

  it("measures the time between busy frames, from zero after a rest", (t) => {
    const { frames, turntable, visibility } = createTurntable(t);
    turntable.busyDraws = 1;

    visibility.show(true);
    frames.run(100);
    frames.run(116);
    turntable.wake();
    frames.run(500);

    assert.deepEqual(turntable.elapsed, [0, 16, 0]);
  });

  it("wakes when a poll finds a change", (t) => {
    t.mock.timers.enable({ apis: ["setInterval"] });
    const { frames, turntable, visibility } = createTurntable(t);
    visibility.show(true);
    frames.run();

    t.mock.timers.tick(250);
    assert.equal(frames.length, 0);

    turntable.changed = true;
    t.mock.timers.tick(250);
    assert.equal(frames.length, 1);
  });
});
