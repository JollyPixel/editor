// Import Node.js Dependencies
import {
  afterEach,
  beforeEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

// Import Third-party Dependencies
import {
  EditorPackages,
  type EditorPage
} from "@jolly-pixel/server/node";
import { voxelMapEditor } from "@jolly-pixel/server/testing";

// Import Internal Dependencies
import { EDITOR_PAGE_REBUILT_EVENT } from "../../../shared/editorPageRebuilt.ts";
import { EditorPageFiles } from "../../../vite/pages/EditorPageFiles.ts";
import {
  EDITOR_PAGE_SETTLE_MS,
  type EditorPagesWatcher
} from "../../../vite/pages/EditorPagesWatcher.ts";
import { TempDir } from "../../helpers/tempDir.ts";

// CONSTANTS
const kBuiltAt = new Date("2026-01-01T00:00:00.000Z");
const kReadAt = new Date("2026-01-01T02:00:00.000Z");

describe("EditorPagesWatcher", () => {
  let dir: TempDir;
  let sent: string[];
  let warnings: string[];
  let watcher: EditorPagesWatcher;

  beforeEach(async() => {
    dir = await TempDir.create({
      "prebuilt/index.html": "page",
      "map/index.html": "page"
    });
    await fs.utimes(dir.path("map/index.html"), kBuiltAt, kBuiltAt);
    sent = [];
    warnings = [];
    const pages: Record<string, EditorPage> = {
      map: { kind: "built" },
      model: { kind: "built" },
      prebuilt: { kind: "prebuilt" },
      compiled: {
        kind: "source",
        html: dir.path("compiled", "index.html")
      }
    };
    watcher = new EditorPageFiles(new EditorPackages(
      Object.entries(pages).map(([name, page]) => voxelMapEditor(dir.path(name), { name, page }))
    )).watch({
      config: {
        logger: {
          warn: (message) => warnings.push(message)
        }
      },
      ws: {
        send: (event, { name }) => sent.push(`${event} ${name}`)
      }
    });
  });

  afterEach(async() => {
    watcher.close();
    await dir[Symbol.asyncDispose]();
  });

  async function settle(
    announced = 0
  ): Promise<void> {
    const deadline = Date.now() + (EDITOR_PAGE_SETTLE_MS * 10);
    while (sent.length < announced && Date.now() < deadline) {
      await sleep(25);
    }
    await sleep(EDITOR_PAGE_SETTLE_MS * 2);
  }

  test("announces once each rebuilt page that is neither prebuilt nor compiled", async() => {
    await dir.write("map/assets/index.js", "bundle");
    for (const name of ["prebuilt", "compiled", "map", "model"]) {
      await dir.write(`${name}/index.html`, "rebuilt page");
    }
    await settle(2);

    assert.deepEqual(sent.toSorted(), [
      `${EDITOR_PAGE_REBUILT_EVENT} map`,
      `${EDITOR_PAGE_REBUILT_EVENT} model`
    ]);
    assert.deepEqual(warnings, []);
  });

  test("keeps watching a folder a build empties and refills", async() => {
    await dir.write("map/assets/index.js", "bundle");
    await settle(1);
    await fs.rm(dir.path("map/assets"), { recursive: true });
    await dir.write("map/assets/index.js", "bundle");
    await settle(2);

    assert.equal(sent.length, 2);
  });

  test("ignores a read of a file, and everything once closed", async() => {
    await fs.utimes(dir.path("map/index.html"), kReadAt, kBuiltAt);
    await settle();
    assert.deepEqual(sent, []);

    watcher.close();
    await dir.write("map/index.html", "rebuilt page");
    await settle();
    assert.deepEqual(sent, []);
  });
});
