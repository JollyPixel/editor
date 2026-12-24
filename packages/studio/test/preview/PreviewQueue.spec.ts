// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { PreviewQueue } from "../../src/preview/PreviewQueue.ts";
import { servePreviews } from "../../src/preview/page/servePreviews.ts";

type RenderedViews = Uint8Array<ArrayBuffer>[];

function connect(
  options: { timeoutMs?: number; } = {}
) {
  const channel = new MessageChannel();
  const asked: string[] = [];
  const renders: PromiseWithResolvers<RenderedViews>[] = [];
  servePreviews(channel.port2, Promise.resolve({
    render: (assetId, size, views) => {
      asked.push(`${assetId}:${size}:${views.join("+")}`);
      const render = Promise.withResolvers<RenderedViews>();
      renders.push(render);

      return render.promise;
    }
  }));
  const queue = new PreviewQueue({
    port: channel.port1,
    size: () => 512,
    ...options
  });

  return {
    queue,
    asked,
    async finish(
      index: number,
      ...images: number[]
    ): Promise<void> {
      await deliver();
      renders[index].resolve(images.map((byte) => Uint8Array.of(byte)));
    },
    async fail(
      index: number,
      reason: string
    ): Promise<void> {
      await deliver();
      renders[index].reject(new Error(reason));
    },
    [Symbol.dispose]: () => queue.dispose()
  };
}

async function deliver(): Promise<void> {
  for (let turn = 0; turn < 4; turn++) {
    await new Promise(setImmediate);
  }
}

describe("PreviewQueue", () => {
  test("renders one asset at a time, in request order, as PNG bytes", async() => {
    using previews = connect();
    const { queue, asked, finish } = previews;

    const first = queue.preview("model");
    const second = queue.preview("map");
    await finish(0, 1);
    assert.equal(asked.length, 1);
    assert.deepEqual(await first, {
      type: "image/png",
      bytes: Uint8Array.of(1)
    });
    await finish(1, 3);

    assert.deepEqual((await second).bytes, Uint8Array.of(3));
    assert.deepEqual(asked, ["model:512:iso", "map:512:iso"]);
  });

  test("renders the views and size a render asks for, one image each", async() => {
    using previews = connect();
    const { queue, asked, finish } = previews;

    const sheet = queue.render("model", { views: ["front", "top"], size: 300 });
    const short = queue.render("map", { views: ["iso", "left"], size: 300 });
    await finish(0, 1, 2);
    assert.deepEqual(await sheet, [
      { view: "front", image: Uint8Array.of(1) },
      { view: "top", image: Uint8Array.of(2) }
    ]);
    await finish(1, 3);

    await assert.rejects(short, /answered 1 images for 2 views/);
    assert.deepEqual(asked, ["model:300:front+top", "map:300:iso+left"]);
  });

  test("rejects a render the frame fails, then serves the next one", async() => {
    using previews = connect();
    const { queue, fail, finish } = previews;

    const failing = queue.preview("model");
    const next = queue.preview("map");
    await fail(0, "No scene component shows \"sound\" assets.");
    await assert.rejects(failing, /No scene component shows "sound" assets/);
    await finish(1, 7);

    assert.deepEqual((await next).bytes, Uint8Array.of(7));
  });

  test("gives up on a render that times out and ignores its late reply", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    using previews = connect({ timeoutMs: 1_000 });
    const { queue, finish } = previews;

    const slow = queue.preview("model");
    const next = queue.preview("map");
    await deliver();
    t.mock.timers.tick(1_000);
    await assert.rejects(slow, /Rendering "model" timed out/);
    await finish(0, 1);
    await finish(1, 2);

    assert.deepEqual((await next).bytes, Uint8Array.of(2));
  });

  test("rejects every waiting render when disposed", async() => {
    const { queue } = connect();
    const pending = [queue.preview("model"), queue.preview("map")];

    queue.dispose();

    for (const render of [...pending, queue.preview("other")]) {
      await assert.rejects(render, /The preview frame closed/);
    }
  });
});
