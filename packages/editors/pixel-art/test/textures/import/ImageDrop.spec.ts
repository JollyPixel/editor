// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ImageDrop } from "../../../src/textures/import/ImageDrop.ts";
import {
  TextureImportError
} from "../../../src/textures/import/errors/TextureImportError.ts";

// CONSTANTS
const kText = {
  kind: "string",
  type: "image/png"
};
const kPng = new File([""], "grass.png", { type: "image/png" });

function createDrop(
  init: Partial<Record<keyof DataTransfer, unknown[]>>
): ImageDrop {
  return new ImageDrop({
    types: ["Files"],
    items: [],
    files: [],
    ...init
  } as unknown as DataTransfer);
}

function dragged(
  type: string
): Partial<DataTransferItem> {
  return {
    kind: "file",
    type
  };
}

describe("ImageDrop", () => {
  test("a drag is supported for one image file item, while the file list is protected", () => {
    const cases: [string, ImageDrop, [boolean, boolean, string | null]][] = [
      ["image", createDrop({ items: [dragged("image/png")] }), [true, true, "image/png"]],
      ["unsupported", createDrop({ items: [dragged("image/svg+xml")] }), [true, false, "image/svg+xml"]],
      ["several", createDrop({ items: [dragged("image/png"), dragged("image/png")] }), [true, false, null]],
      ["text", createDrop({ types: [], items: [kText] }), [false, false, null]],
      ["URL", createDrop({ types: ["text/uri-list"], files: [kPng] }), [true, false, null]],
      ["bare URL", createDrop({ types: ["text/uri-list"] }), [false, false, null]],
      ["no transfer", new ImageDrop(null), [false, false, null]]
    ];

    for (const [title, drop, expected] of cases) {
      assert.deepEqual([drop.carriesFiles, drop.supported, drop.draggedType], expected, title);
    }
  });

  test("returns the single dropped image, by type or by extension", () => {
    const untyped = new File([""], "stone.webp");

    for (const file of [kPng, untyped]) {
      const drop = createDrop({ files: [file] });
      assert.equal(drop.file(), file);
      assert.ok(drop.supported);
    }
  });

  test("rejects no file, several files, unsupported formats and directories", () => {
    const svg = new File([""], "logo.svg", { type: "image/svg+xml" });
    const misnamed = new File([""], "logo.png", { type: "image/svg+xml" });
    const directory = {
      ...dragged("image/png"),
      webkitGetAsEntry() {
        return { isDirectory: true } as FileSystemEntry;
      }
    };
    const cases: [ImageDrop, string, File | null][] = [
      [new ImageDrop(null), "Drop one image file", null],
      [createDrop({ files: [kPng, kPng] }), "Drop one image file", null],
      [createDrop({ files: [svg] }), "Unsupported image format", svg],
      [createDrop({ files: [misnamed] }), "Unsupported image format", misnamed],
      [createDrop({ files: [kPng], items: [directory] }), "Unsupported image format", null]
    ];

    for (const [drop, message, singleFile] of cases) {
      assert.throws(() => drop.file(), new TextureImportError(message));
      assert.equal(drop.singleFile, singleFile);
      assert.equal(drop.draggedType, null);
      assert.ok(!drop.supported);
    }
  });
});
