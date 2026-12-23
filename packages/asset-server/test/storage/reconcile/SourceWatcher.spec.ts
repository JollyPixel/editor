// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import { MemoryAssetSource } from "@jolly-pixel/asset-source";
import { FilesystemAssetSource } from "@jolly-pixel/asset-source/node";

// Import Internal Dependencies
import {
  SourceWatcher,
  type SourceChangeHandler
} from "#src/storage/reconcile/index.ts";
import { syncHarness } from "../../helpers/backend.ts";
import { tempDirectory } from "../../helpers/tempDirectory.ts";
import { waitFor } from "../../helpers/waitFor.ts";

function recordingWatcher(
  t: TestContext,
  onChange: SourceChangeHandler = async() => void 0
) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const passes: string[][] = [];
  const watcher = new SourceWatcher({
    source: new MemoryAssetSource(),
    debounce: 100,
    onChange: (files) => {
      passes.push([...files].sort());

      return onChange(files);
    }
  });

  return {
    watcher,
    passes,
    async elapse() {
      t.mock.timers.tick(100);
      await watcher.settle();
    }
  };
}

describe("SourceWatcher — debounce", () => {
  test("coalesces a burst of notifications into one call", async(t) => {
    const { watcher, passes, elapse } = recordingWatcher(t);

    watcher.notify("a.png", "file");
    t.mock.timers.tick(99);
    watcher.notify("a.png", "file");
    watcher.notify("maps", "folder");
    watcher.notify("c.png", "file");
    t.mock.timers.tick(99);
    assert.deepEqual(passes, []);
    await elapse();

    assert.deepEqual(passes, [["a.png", "c.png"]]);
  });

  test("a burst that settles during a call runs one more call", async(t) => {
    let startedDuringFirst = 0;
    const { watcher, passes, elapse } = recordingWatcher(t, async() => {
      if (passes.length === 1) {
        await setImmediate();
        watcher.notify("maps", "folder");
        t.mock.timers.tick(100);
        startedDuringFirst = passes.length - 1;
      }
    });

    watcher.notify("a.png", "file");
    await elapse();

    assert.deepEqual(passes, [["a.png"], []]);
    assert.strictEqual(startedDuringFirst, 0);
  });

  test("keeps calling after a failing handler", async(t) => {
    const { watcher, passes, elapse } = recordingWatcher(
      t,
      () => Promise.reject(new Error("folders unreadable"))
    );

    watcher.notify("a.png", "file");
    await elapse();
    watcher.notify("b.png", "file");
    await elapse();

    assert.deepEqual(passes, [["a.png"], ["b.png"]]);
  });

  test("close leaves no timer armed", async(t) => {
    const { watcher, passes, elapse } = recordingWatcher(t);

    watcher.notify("a.png", "file");
    await watcher.close();
    await elapse();

    assert.deepEqual(passes, []);
  });

  test("close clears the numeric timer handles of a browser", async(t) => {
    const { watcher } = recordingWatcher(t);
    t.mock.timers.reset();
    t.mock.method(globalThis, "setTimeout", () => 1);
    const clear = t.mock.method(globalThis, "clearTimeout", () => void 0);

    watcher.notify("a.bin", "file");
    await watcher.close();

    assert.strictEqual(clear.mock.calls[0].arguments[0], 1);
  });
});

describe("SourceWatcher — start", () => {
  test("is a no-op for a source without watch", async(t) => {
    const { watcher } = recordingWatcher(t);

    await watcher.start();

    assert.strictEqual(watcher.watching, false);
  });

  test("a file written outside the editor reaches the log", async() => {
    await using directory = await tempDirectory();
    await using harness = await syncHarness({
      source: new FilesystemAssetSource(directory.root)
    });
    await harness.watcher.start();
    assert.strictEqual(harness.watcher.watching, true);

    await fs.writeFile(path.join(directory.root, "external.png"), "from a tool");
    await waitFor(() => harness.projector.assetAt("external.png") !== null);

    const [{ eventType, actor }] = await harness.lifecycle();
    assert.strictEqual(eventType, "asset.created");
    assert.deepEqual(actor, { type: "system", source: "fs-watcher" });
  });
});
