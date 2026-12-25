// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ArchiveRootError } from "#src/session/errors/ArchiveRootError.ts";
import { ArchiveImportDisabledError } from "#src/session/errors/ArchiveImportDisabledError.ts";
import {
  ANIMATION,
  MODEL,
  archiveFile,
  fakeArchives
} from "../helpers/session/archives.ts";

// CONSTANTS
const kAnimationFile = "run.voxelanim.json";

describe("EditorArchives", () => {
  test("saves an archive under the file stem of its asset, or the given name", async() => {
    const { archives, log } = fakeArchives({
      used: [ANIMATION, { id: "gone", kind: ANIMATION.kind }]
    });
    assert.deepEqual(archives.dependencies.map(({ id }) => id), [ANIMATION.id]);

    await archives.download();
    await archives.downloadAsset(ANIMATION.id);
    assert.deepEqual(log, [
      "export model-1",
      "save robot.zip 3",
      "export walk",
      "save walk.zip 3"
    ]);

    const unnamed = fakeArchives({
      target: {
        id: "model-1",
        path: "models/"
      }
    });
    await unnamed.archives.download();
    assert.equal(unnamed.log[1], "save model.zip 3");
  });

  test("imports an archive, asking about existing assets, then opens its root", async() => {
    for (const [options, expected] of [
      [{}, ["import keep", "navigate model-2 null"]],
      [
        { live: true },
        ["ask 1", "import replace", "assign http://localhost:5173/?target=model-2&room=a"]
      ],
      [{ live: true, policy: "copy" }, ["ask 1", "import copy", "navigate model-2 null"]],
      [{ live: true, policy: null }, ["ask 1"]]
    ] as const) {
      const { archives, log } = fakeArchives(options);

      await archives.importFile(archiveFile());

      assert.deepEqual(log, expected, JSON.stringify(options));
    }
  });

  test("links an archive of an accepted dependency, reloading when it replaced one in use", async() => {
    for (const [options, expected] of [
      [{}, ["import keep", "link voxelanimation:walk"]],
      [{ live: true }, ["ask 1", "import replace", "link voxelanimation:walk"]],
      [{ live: true, used: [ANIMATION] }, ["ask 1", "import replace", "reload"]]
    ] as const) {
      const { archives, log, acceptAnimations } = fakeArchives({
        root: ANIMATION,
        live: false,
        ..."used" in options ? { ...options, used: [...options.used] } : options
      });
      acceptAnimations();

      await archives.importFile(archiveFile(), ANIMATION.kind);

      assert.deepEqual(log, expected, JSON.stringify(options));
    }
  });

  test("refuses an archive without the root asked for before importing it", async() => {
    for (const [root, kind] of [
      [{ id: "texture-1", kind: "pixelart" }, undefined],
      [undefined, undefined],
      [MODEL, ANIMATION.kind]
    ] as const) {
      const { archives, log, acceptAnimations } = fakeArchives({ root });
      acceptAnimations();

      await assert.rejects(archives.importFile(archiveFile(), kind), ArchiveRootError);
      assert.deepEqual(log, []);
    }
  });

  test("creates and links a file of an accepted format, until the format is released", async() => {
    const { archives, log, acceptAnimations } = fakeArchives({
      root: ANIMATION,
      picked: kAnimationFile
    });
    const release = acceptAnimations();

    await archives.pickAndImport(ANIMATION.kind);
    assert.deepEqual(log.splice(0), [
      "pick .zip,application/zip,.json",
      "create animations/run.voxelanim.json voxelanimation suffix content",
      "link voxelanimation:created"
    ]);

    release();
    await assert.rejects(archives.importFile(archiveFile(kAnimationFile)), ArchiveRootError);
    assert.deepEqual(log, []);
  });

  test("imports the picked archive, and nothing when the pick is cancelled", async() => {
    for (const [picked, expected] of [
      ["robot.zip", ["import keep", "navigate model-2 null"]],
      [null, []]
    ] as const) {
      const { archives, log } = fakeArchives({ picked });

      await archives.pickAndImport();

      assert.deepEqual(log, ["pick .zip,application/zip", ...expected]);
    }
  });

  test("refuses any import when the session or the role disables it", async() => {
    for (const options of [{ canImport: false }, { mayImport: false }]) {
      const { archives, log, acceptAnimations } = fakeArchives(options);
      acceptAnimations();
      assert.equal(archives.canImport, false);

      for (const importing of [
        () => archives.pickAndImport(),
        () => archives.importFile(archiveFile()),
        () => archives.importFile(archiveFile(kAnimationFile))
      ]) {
        await assert.rejects(importing, ArchiveImportDisabledError);
      }
      assert.deepEqual(log, []);
    }
  });

  test("resets persistent offline data and reloads once the warning is confirmed", async() => {
    for (const [offline, canReset] of [
      [{}, true],
      [{ canReset: false }, false],
      [{ persistent: false }, false],
      [undefined, false]
    ] as const) {
      assert.equal(fakeArchives({ offline }).archives.canReset, canReset);
    }

    for (const [confirm, expected] of [
      [true, ["reset", "reload"]],
      [false, []]
    ] as const) {
      const { archives, log } = fakeArchives({ confirm, offline: {} });
      await archives.reset();

      assert.deepEqual(log, ["confirm Everything is deleted.", ...expected]);
    }
  });
});
