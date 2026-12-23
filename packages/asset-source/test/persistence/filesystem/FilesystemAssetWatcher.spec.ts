// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import path from "node:path";

// Import Third-party Dependencies
import type { ChokidarOptions } from "chokidar";

// Import Internal Dependencies
import {
  FilesystemAssetWatcher,
  type FilesystemWatchHandle
} from "#src/persistence/filesystem/FilesystemAssetWatcher.ts";
import { FilesystemTree } from "#src/persistence/filesystem/FilesystemTree.ts";

// CONSTANTS
const kRoot = path.resolve("workspace");

class FakeWatchHandle extends EventEmitter implements FilesystemWatchHandle {
  closeCount = 0;

  async close(): Promise<void> {
    this.closeCount++;
  }
}

function watchHarness() {
  const handle = new FakeWatchHandle();
  const watched: [root: string, options: ChokidarOptions][] = [];
  const changes: string[] = [];
  const watcher = new FilesystemAssetWatcher(
    new FilesystemTree(kRoot, {
      ignore: ["**/*.log"],
      isTemporary: (name) => name.endsWith(".tmp")
    }),
    (assetPath, type) => changes.push(`${type}:${assetPath}`),
    {
      onReady: () => changes.push("ready"),
      watch: (...args) => {
        watched.push(args);

        return handle;
      }
    }
  );

  return { handle, watched, changes, watcher };
}

describe("FilesystemAssetWatcher", () => {
  test("reports readiness, then file and folder events as POSIX paths", () => {
    const { handle, changes } = watchHarness();

    assert.deepEqual(changes, []);
    handle.emit("ready");
    for (const event of ["add", "change", "unlink"]) {
      handle.emit(event, path.join(kRoot, "textures", "grass.png"));
    }
    for (const event of ["addDir", "unlinkDir"]) {
      handle.emit(event, path.join(kRoot, "textures", "empty"));
    }

    assert.deepEqual(changes, [
      "ready",
      "file:textures/grass.png",
      "file:textures/grass.png",
      "file:textures/grass.png",
      "folder:textures/empty",
      "folder:textures/empty"
    ]);
  });

  test("filters the root and ignored, outside or temporary paths", () => {
    const { handle, changes } = watchHarness();

    handle.emit("addDir", kRoot);
    handle.emit("add", path.join(kRoot, "debug.log"));
    handle.emit("add", path.resolve(kRoot, "..", "outside.png"));
    handle.emit("add", path.join(kRoot, "sprite.png.tmp"));
    handle.emit("unlink", path.join(kRoot, "sprite.png.tmp"));

    assert.deepEqual(changes, []);
  });

  test("configures initial events, stable writes and traversal ignores", () => {
    const [[root, { ignored, ...options }]] = watchHarness().watched;

    assert.strictEqual(root, kRoot);
    assert.deepEqual(options, {
      persistent: true,
      ignoreInitial: true,
      followSymlinks: false,
      awaitWriteFinish: {
        stabilityThreshold: 120,
        pollInterval: 30
      }
    });
    assert.ok(typeof ignored === "function");
    assert.strictEqual(ignored(kRoot), false);
    assert.strictEqual(ignored(path.join(kRoot, "a", "debug.log")), true);
  });

  test("closes the underlying watcher once", () => {
    const { handle, watcher } = watchHarness();

    watcher.close();
    watcher.close();

    assert.deepEqual(handle.eventNames(), []);
    assert.strictEqual(handle.closeCount, 1);
  });
});
