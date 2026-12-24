// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { AssetPreview } from "@jolly-pixel/asset-server/client";

// Import Internal Dependencies
import type { AssetPreviewTarget } from "../../../src/catalog/AssetSummary.ts";
import { AssetPreviewCache } from "../../../src/shell/assets/AssetPreviewCache.ts";
import { AssetPreviewController } from "../../../src/shell/assets/AssetPreviewController.ts";

class FakePreviewCatalog {
  readonly requests: string[] = [];
  #pending = new Map<string, PromiseWithResolvers<AssetPreview | null>>();

  preview(
    assetId: string
  ): Promise<AssetPreview | null> {
    this.requests.push(assetId);
    const pending = Promise.withResolvers<AssetPreview | null>();
    this.#pending.set(assetId, pending);

    return pending.promise;
  }

  async reply(
    assetId: string,
    preview: AssetPreview | null = {
      type: "image/png",
      bytes: new TextEncoder().encode(assetId)
    }
  ): Promise<void> {
    const pending = this.#pending.get(assetId);
    assert.ok(pending, assetId);
    pending.resolve(preview);
    await new Promise(setImmediate);
  }
}

function target(
  assetId: string,
  revision = "r1",
  source: AssetPreviewTarget["source"] = "server"
): AssetPreviewTarget {
  return {
    assetId,
    revision,
    source
  };
}

function previewCache(
  capacity?: number
) {
  const server = new FakePreviewCatalog();
  const frame = new FakePreviewCatalog();
  const cache = new AssetPreviewCache({ server, frame }, capacity);

  return {
    cache,
    server,
    frame,
    async fetched(
      assetId: string
    ): Promise<string | null> {
      const loaded = cache.load(target(assetId));
      await server.reply(assetId);

      return loaded;
    },
    [Symbol.dispose]: () => cache.dispose()
  };
}

describe("AssetPreviewCache", () => {
  test("asks the catalog once per revision of an asset", async() => {
    using previews = previewCache();
    const { cache, server } = previews;

    const loads = [cache.load(target("grass")), cache.load(target("grass"))];
    await server.reply("grass");
    const [first, second] = await Promise.all(loads);

    assert.match(first ?? "", /^blob:/);
    assert.equal(second, first);
    assert.equal(await cache.load(target("grass")), first);
    assert.deepEqual(server.requests, ["grass"]);

    const next = cache.load(target("grass", "r2"));
    await server.reply("grass");
    assert.notEqual(await next, first);
    assert.deepEqual(server.requests, ["grass", "grass"]);
  });

  test("asks the source of each target", async() => {
    using previews = previewCache();
    const { cache, server, frame } = previews;

    const model = cache.load(target("model", "r1", "frame"));
    await frame.reply("model");

    assert.match(await model ?? "", /^blob:/);
    assert.deepEqual([frame.requests, server.requests], [["model"], []]);
  });

  test("revokes the least recently used preview past its capacity", async(t) => {
    const revoke = t.mock.method(URL, "revokeObjectURL");
    using previews = previewCache(2);

    await previews.fetched("a");
    const urlB = await previews.fetched("b");
    await previews.cache.load(target("a"));
    await previews.fetched("c");

    assert.deepEqual(revoke.mock.calls.map((call) => call.arguments[0]), [urlB]);
  });

  test("dispose revokes every preview and drops one still on its way", async(t) => {
    const revoke = t.mock.method(URL, "revokeObjectURL");
    const { cache, server, fetched } = previewCache();
    const urlA = await fetched("a");
    const loadedB = cache.load(target("b"));

    cache.dispose();
    await server.reply("b");

    assert.deepEqual(revoke.mock.calls.map((call) => call.arguments[0]), [urlA]);
    assert.equal(await loadedB, null);
  });
});

describe("AssetPreviewController", () => {
  function shownPreview() {
    const previews = previewCache();
    const controller = new AssetPreviewController({
      requestUpdate: () => undefined
    });
    controller.show(previews.cache, target("grass"));

    return {
      ...previews,
      controller
    };
  }

  test("loads without an image until the preview arrives, or none exists", async() => {
    for (const preview of [undefined, null]) {
      using shown = shownPreview();
      const { controller, cache, server } = shown;

      assert.deepEqual([controller.url, controller.loading], [null, true]);
      await server.reply("grass", preview);

      assert.equal(controller.loading, false);
      assert.equal(controller.url, await cache.load(target("grass")));
      assert.equal(controller.url === null, preview === null);
    }
  });

  test("drops a preview that arrives after the selection changed", async() => {
    using shown = shownPreview();
    const { controller, cache, server } = shown;

    controller.show(cache, target("stone"));
    await server.reply("stone");
    await server.reply("grass");

    assert.ok(controller.url);
    assert.equal(controller.url, await cache.load(target("stone")));
  });

  test("keeps the image while the next revision of the asset loads", async() => {
    using shown = shownPreview();
    const { controller, cache, server } = shown;
    await server.reply("grass");
    const first = controller.url;

    controller.show(cache, target("grass", "r2"));
    assert.ok(first);
    assert.equal(controller.url, first);
    await server.reply("grass");

    assert.notEqual(controller.url, first);
    assert.equal(controller.url, await cache.load(target("grass", "r2")));
  });

  test("clears the image when another asset is selected or another catalog bound", async() => {
    using other = previewCache();
    for (const [cache, assetId] of [[null, "stone"], [other.cache, "grass"]] as const) {
      using shown = shownPreview();
      await shown.server.reply("grass");
      assert.ok(shown.controller.url);

      shown.controller.show(cache ?? shown.cache, target(assetId));

      assert.equal(shown.controller.url, null);
    }
  });
});
