// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it,
  type TestContext
} from "node:test";

// Import Internal Dependencies
import { Turntable } from "../../../src/features/preview/Turntable.ts";
import type { PreviewStage } from "../../../src/features/preview/PreviewStage.ts";
import { FakeFrames } from "../../helpers/frames.ts";

class FakeResizeObserver {
  observe = () => void 0;
  disconnect = () => void 0;
}

class FakeIntersectionObserver extends FakeResizeObserver {
  static show: (isIntersecting: boolean) => void;

  constructor(
    callback: (entries: Array<{ isIntersecting: boolean; }>) => void
  ) {
    super();
    FakeIntersectionObserver.show = (isIntersecting) => callback([{ isIntersecting }]);
  }
}

class CountingTurntable extends Turntable {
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
    return this.busyDraws-- > 0;
  }
}

function setup(
  t: TestContext
) {
  const { IntersectionObserver, ResizeObserver } = globalThis;
  Object.assign(globalThis, {
    IntersectionObserver: FakeIntersectionObserver,
    ResizeObserver: FakeResizeObserver
  });
  const turntable = new CountingTurntable(
    document.createElement("div"),
    {} as PreviewStage
  );
  t.after(() => {
    turntable.dispose();
    Object.assign(globalThis, {
      IntersectionObserver,
      ResizeObserver
    });
  });
  const frames = new FakeFrames(t);

  return {
    frames,
    turntable,
    show: FakeIntersectionObserver.show
  };
}

describe("Turntable", () => {
  it("draws once visible, for as long as a draw reports more work, timed from its last rest", (t) => {
    const { frames, turntable, show } = setup(t);
    turntable.busyDraws = 1;
    assert.equal(frames.length, 0);

    show(true);
    frames.run(100);
    frames.run(116);
    assert.equal(frames.length, 0);

    turntable.wake();
    turntable.wake();
    assert.equal(frames.length, 1);
    frames.run(500);
    assert.deepEqual(turntable.elapsed, [0, 16, 0]);
  });

  it("ignores wakes while hidden or disposed", (t) => {
    const { frames, turntable, show } = setup(t);
    turntable.wake();
    assert.equal(frames.length, 0);

    show(true);
    show(false);
    assert.equal(frames.length, 0);

    show(true);
    turntable.dispose();
    turntable.wake();
    assert.equal(frames.length, 0);
  });

  it("wakes when a poll finds a change", (t) => {
    t.mock.timers.enable({ apis: ["setInterval"] });
    const { frames, turntable, show } = setup(t);
    show(true);
    frames.run();

    t.mock.timers.tick(250);
    assert.equal(frames.length, 0);

    turntable.changed = true;
    t.mock.timers.tick(250);
    assert.equal(frames.length, 1);
  });
});
