// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  AnimationLoopFrameSource,
  type AnimationLoopRendererCallback
} from "../../src/index.ts";

describe("Loop.AnimationLoopFrameSource", () => {
  test("forwards renderer frames until stopped", () => {
    const renderer = {
      callback: null as AnimationLoopRendererCallback | null,
      setAnimationLoop(callback: AnimationLoopRendererCallback | null) {
        this.callback = callback;
      }
    };
    const source = new AnimationLoopFrameSource(renderer);
    const times: number[] = [];

    source.start((now) => times.push(now));
    renderer.callback?.(16);
    renderer.callback?.(32);
    source.stop();

    assert.deepEqual(times, [16, 32]);
    assert.equal(renderer.callback, null);
  });
});
