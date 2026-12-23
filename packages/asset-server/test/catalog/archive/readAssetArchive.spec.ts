// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { zipSync } from "fflate";

// Import Internal Dependencies
import {
  AssetArchiveError,
  readAssetArchive,
  type ArchiveLimits
} from "#src/index.ts";
import { zipArchive } from "../../helpers/archive.ts";
import { bytes } from "../../helpers/bytes.ts";
import { linkReference } from "../../helpers/kinds.ts";

// CONSTANTS
const kEntry = {
  id: "a",
  kind: "link",
  path: "a.link"
};
const kFile = { "a.link": bytes("0123456789") };

function manifest(
  ...assets: object[]
): object {
  return { version: 1, assets };
}

function assertRejected(
  archive: Uint8Array,
  rejection: string,
  message: string,
  limits?: ArchiveLimits
): void {
  const { ok, val } = readAssetArchive(archive, limits);

  assert.strictEqual(ok, false, message);
  assert.ok(val instanceof AssetArchiveError);
  assert.strictEqual(val.rejection, rejection, message);
}

describe("readAssetArchive", () => {
  test("rejects bytes that are not an archive with a valid manifest", () => {
    const cases: [name: string, archive: Uint8Array, rejection: string][] = [
      ["not a ZIP", bytes("not a zip"), "corrupt"],
      ["no manifest", zipSync(kFile), "manifest-missing"],
      ["not JSON", zipSync({ "bundle.json": bytes("{") }), "manifest-invalid"],
      ["another shape", zipArchive({ assets: "none" }), "manifest-invalid"],
      ["another version", zipArchive({ version: 2, assets: [] }), "unsupported-version"],
      [
        "root outside the archive",
        zipArchive({ ...manifest(kEntry), root: linkReference("b") }, kFile),
        "manifest-invalid"
      ]
    ];
    for (const [name, archive, rejection] of cases) {
      assertRejected(archive, rejection, name);
    }
  });

  test("rejects unsafe and reserved paths, listed or not", () => {
    const listed = [
      ["../a.link", "unsafe-path"],
      ["a.link:stream", "unsafe-path"],
      [".jollypixel/assets.json", "reserved-path"]
    ];
    for (const [path, rejection] of listed) {
      assertRejected(
        zipArchive(manifest({ ...kEntry, path }), rejection === "unsafe-path" ? { [path]: bytes("") } : {}),
        rejection,
        path
      );
    }
    assertRejected(
      zipArchive(manifest(), { ".jollypixel/state.json": bytes("{}") }),
      "reserved-path",
      "unlisted"
    );
  });

  test("rejects entries that do not match the manifest", () => {
    const cases: [name: string, archive: Uint8Array, rejection: string][] = [
      ["asset without an entry", zipArchive(manifest(kEntry)), "missing-entry"],
      ["part without an entry", zipArchive(manifest({ ...kEntry, parts: ["p"] }), kFile), "missing-entry"],
      ["file absent from the manifest", zipArchive(manifest(), kFile), "unexpected-entry"],
      ["asset listed twice", zipArchive(manifest(kEntry, kEntry), kFile), "duplicate"],
      [
        "part listed twice",
        zipArchive(manifest({ ...kEntry, parts: ["p", "p"] }), {
          ...kFile,
          "a.link.parts/p.bin": bytes("1"),
          "a.link.parts/p.dat": bytes("2")
        }),
        "duplicate"
      ]
    ];
    for (const [name, archive, rejection] of cases) {
      assertRejected(archive, rejection, name);
    }
  });

  test("enforces the entry and archive size caps", () => {
    const archive = zipArchive(manifest(kEntry), kFile);

    for (const limits of [{ maxEntryBytes: 4 }, { maxBytes: 12 }]) {
      assertRejected(archive, "too-large", JSON.stringify(limits), limits);
    }
    assert.strictEqual(readAssetArchive(archive).ok, true);
  });

  test("ignores what an operating system adds when re-zipping", () => {
    const archive = readAssetArchive(zipArchive(manifest(kEntry), {
      ...kFile,
      "__MACOSX/._a.link": bytes("fork"),
      "maps/": new Uint8Array(),
      ".DS_Store": bytes("finder"),
      "maps/.DS_Store": bytes("finder")
    })).unwrap();

    assert.deepEqual(archive.assets.map(({ path }) => path), ["a.link"]);
  });
});
