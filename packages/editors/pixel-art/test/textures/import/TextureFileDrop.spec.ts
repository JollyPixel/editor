// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { claimingDrop } from "../../../src/textures/import/TextureFileDrop.ts";

describe("claimingDrop", () => {
  test("claims a file by its MIME type, or once dropped by its name ending, ignoring case", () => {
    const blockset = {
      types: ["application/zip", "application/json"],
      extensions: [".zip", ".blockset.json"],
      label: "Drop blockset to add",
      drop: () => undefined
    };

    for (const [type, name, claimed] of [
      ["application/zip", undefined, true],
      ["image/png", undefined, false],
      ["", "Stone.BLOCKSET.json", true],
      ["", "grass.png", false],
      ["application/json", "notes.json", true]
    ] as const) {
      assert.equal(
        claimingDrop([blockset], { type, name }),
        claimed ? blockset : undefined,
        `${type} ${name}`
      );
    }
  });
});
