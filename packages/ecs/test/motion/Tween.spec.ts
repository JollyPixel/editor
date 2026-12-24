// Import Node.js Dependencies
import {
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  Easing,
  Tween,
  type TweenOptions
} from "../../src/index.ts";

function createTween(
  options: Partial<TweenOptions> = {}
) {
  const applied: number[] = [];
  const tween = new Tween({
    duration: 4,
    apply: (value) => applied.push(value),
    ...options
  });
  const finished = mock.fn();
  tween.finished.connect(finished);

  return {
    tween,
    applied,
    finishes: () => finished.mock.callCount(),
    progressOver: (steps: number) => Array.from({ length: steps }, () => {
      tween.step(1);

      return tween.progress;
    })
  };
}

describe("Tween", () => {
  test("rests until played, applies the eased progress, then finishes once at the end", () => {
    const { tween, applied, finishes } = createTween({
      easing: Easing.from({ type: "quad", direction: "in" })
    });
    tween.step(1);
    assert.equal(tween.progress, 0);
    tween.forward();
    tween.step(2);
    assert.equal(finishes(), 0);
    tween.step(3);
    tween.step(1);
    tween.forward().step(1);
    assert.deepEqual(applied, [0.25, 1]);
    assert.equal(finishes(), 1);
  });

  test("turns back along the same curve from where it is", () => {
    const { tween, applied, finishes, progressOver } = createTween({
      easing: Easing.from({ type: "quad", direction: "out" })
    });
    tween.forward();
    progressOver(2);
    tween.backward();
    progressOver(2);
    assert.deepEqual(applied, [0.4375, 0.75, 0.4375, 0]);
    assert.equal(finishes(), 1);
  });

  test("loops without losing the time past the end", () => {
    const { tween, finishes } = createTween();
    tween.loop();
    tween.step(3);
    tween.step(3);
    assert.equal(tween.progress, 0.5);
    assert.equal(finishes(), 0);
  });

  test("ping-pongs from its progress, holding at each end", () => {
    const { tween, finishes, progressOver } = createTween({ duration: 2 });
    tween.pingPong({ hold: 1 });
    assert.deepEqual(progressOver(8), [0, 0.5, 1, 1, 0.5, 0, 0, 0.5]);
    tween.progress = 0.5;
    tween.pingPong({ hold: 1 });
    assert.deepEqual(progressOver(3), [1, 1, 0.5]);
    tween.progress = 1;
    tween.pingPong({ hold: 1 });
    assert.deepEqual(progressOver(2), [1, 0.5]);
    assert.equal(finishes(), 0);
  });

  test("clamps, applies and stops when its progress is set", () => {
    const { tween, applied } = createTween();
    tween.loop();
    tween.progress = 7;
    tween.progress = 1;
    tween.step(1);
    assert.equal(tween.progress, 1);
    assert.deepEqual(applied, [1]);
  });

  test("can be played again by a finished listener", () => {
    const { tween } = createTween();
    tween.finished.connect(() => tween.backward(), { once: true });
    tween.forward();
    tween.step(4);
    tween.step(1);
    assert.equal(tween.progress, 0.75);
  });

  test("does not finish when apply turns it back at the end", () => {
    const { tween, finishes } = createTween({
      apply: (value) => value === 1 && tween.backward()
    });
    tween.forward();
    tween.step(4);
    assert.equal(finishes(), 0);
    tween.step(4);
    assert.equal(tween.progress, 0);
    assert.equal(finishes(), 1);
  });

  test("rejects a duration or a hold it cannot play", () => {
    for (const invalid of [-1, NaN, Infinity]) {
      assert.throws(() => createTween({ duration: invalid }), RangeError);
      assert.throws(() => createTween().tween.pingPong({ hold: invalid }), RangeError);
    }
    assert.throws(() => createTween({ duration: 0 }), RangeError);
  });
});
