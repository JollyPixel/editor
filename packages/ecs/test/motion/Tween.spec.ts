// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  mock,
  test
} from "node:test";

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

  return { tween, applied, finished };
}

function progressOver(
  tween: Tween,
  steps: number
): number[] {
  return Array.from({ length: steps }, () => {
    tween.step(1);

    return tween.progress;
  });
}

describe("Tween", () => {
  test("rests until it is played", () => {
    const { tween, applied } = createTween();

    tween.step(1);

    assert.strictEqual(tween.progress, 0);
    assert.deepEqual(applied, []);
  });

  test("applies the eased progress, then finishes once at the end", () => {
    const { tween, applied, finished } = createTween({
      easing: Easing.from({ type: "quad", direction: "in" })
    });

    tween.forward();
    tween.step(2);
    assert.strictEqual(finished.mock.callCount(), 0);
    tween.step(3);
    tween.step(1);
    tween.forward().step(1);

    assert.deepEqual(applied, [0.25, 1]);
    assert.strictEqual(finished.mock.callCount(), 1);
  });

  test("turns back along the same curve from where it is", () => {
    const { tween, applied, finished } = createTween({
      easing: Easing.from({ type: "quad", direction: "out" })
    });

    tween.forward();
    tween.step(1);
    tween.step(1);
    tween.backward();
    tween.step(1);
    tween.step(1);

    assert.deepEqual(applied, [0.4375, 0.75, 0.4375, 0]);
    assert.strictEqual(finished.mock.callCount(), 1);
  });

  test("loops without losing the time past the end", () => {
    const { tween, finished } = createTween();

    tween.loop();
    tween.step(3);
    tween.step(3);

    assert.strictEqual(tween.progress, 0.5);
    assert.strictEqual(finished.mock.callCount(), 0);
  });

  test("ping-pongs, holding at each end", () => {
    const { tween, finished } = createTween({ duration: 2 });

    tween.pingPong({ hold: 1 });

    assert.deepEqual(progressOver(tween, 8), [0, 0.5, 1, 1, 0.5, 0, 0, 0.5]);
    assert.strictEqual(finished.mock.callCount(), 0);
  });

  test("ping-pongs from the current progress, holding first at the far end", () => {
    const { tween } = createTween({ duration: 2 });

    tween.progress = 0.5;
    tween.pingPong({ hold: 1 });
    assert.deepEqual(progressOver(tween, 3), [1, 1, 0.5]);

    tween.progress = 1;
    tween.pingPong({ hold: 1 });
    assert.deepEqual(progressOver(tween, 2), [1, 0.5]);
  });

  test("setting the progress clamps, applies and stops the motion", () => {
    const { tween, applied } = createTween();

    tween.loop();
    tween.progress = 7;
    tween.step(1);

    assert.strictEqual(tween.progress, 1);
    assert.deepEqual(applied, [1]);
  });

  test("a finished listener can play the tween again", () => {
    const { tween } = createTween();
    tween.finished.connect(() => tween.backward(), { once: true });

    tween.forward();
    tween.step(4);
    tween.step(1);

    assert.strictEqual(tween.progress, 0.75);
  });

  test("does not finish when apply turns it back at the end", () => {
    const { tween, finished } = createTween({
      apply: (value) => {
        if (value === 1) {
          tween.backward();
        }
      }
    });

    tween.forward();
    tween.step(4);
    assert.strictEqual(finished.mock.callCount(), 0);

    tween.step(4);
    assert.strictEqual(tween.progress, 0);
    assert.strictEqual(finished.mock.callCount(), 1);
  });

  test("rejects a duration or a hold it cannot play", () => {
    for (const duration of [0, -1, NaN, Infinity]) {
      assert.throws(() => createTween({ duration }), RangeError);
    }
    for (const hold of [-1, NaN, Infinity]) {
      assert.throws(() => createTween().tween.pingPong({ hold }), RangeError);
    }
  });
});
