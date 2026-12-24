// Import Node.js Dependencies
import {
  afterEach,
  beforeEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { SnapshotSheet } from "../../src/golem/SnapshotSheet.ts";

// CONSTANTS
const kGlobals = {
  createImageBitmap: globalThis.createImageBitmap,
  OffscreenCanvas: globalThis.OffscreenCanvas
};

let drawn: unknown[] = [];
let closed = 0;

class FakeCanvas {
  readonly width: number;
  readonly height: number;

  constructor(
    width: number,
    height: number
  ) {
    this.width = width;
    this.height = height;
  }

  getContext() {
    return {
      fillRect: () => undefined,
      measureText: () => {
        return { width: 10 };
      },
      fillText: (label: string) => drawn.push(label),
      drawImage: (_image: unknown, ...box: number[]) => drawn.push(box)
    };
  }

  async convertToBlob(): Promise<Blob> {
    return new Blob(["sheet"]);
  }
}

beforeEach(() => {
  drawn = [];
  closed = 0;
  Object.assign(globalThis, {
    OffscreenCanvas: FakeCanvas,
    createImageBitmap: async() => {
      return {
        width: 200,
        height: 100,
        close: () => closed++
      };
    }
  });
});
afterEach(() => {
  Object.assign(globalThis, kGlobals);
});

describe("SnapshotSheet", () => {
  test("keeps the size of a single image", async() => {
    const sheet = await new SnapshotSheet(1, 1024).compose([
      { view: "editor", image: new Uint8Array() }
    ]);

    assert.deepEqual([sheet.width, sheet.height], [200, 100]);
    assert.equal(new TextDecoder().decode(sheet.bytes), "sheet");
    assert.deepEqual(drawn, [[0, 0]]);
    assert.equal(closed, 1);
  });

  test("fits several images in labelled cells, a row up to three, then a grid", async() => {
    const image = new Uint8Array();
    const sheet = await new SnapshotSheet(4, 204).compose([
      { view: "iso", image },
      { view: "front", image },
      { view: "left", image },
      { view: "top", image }
    ]);

    assert.deepEqual([sheet.width, sheet.height], [204, 204]);
    assert.deepEqual(drawn, [
      [1, 26, 100, 50],
      "iso",
      [103, 26, 100, 50],
      "front (+Z)",
      [1, 128, 100, 50],
      "left (-X)",
      [103, 128, 100, 50],
      "top (+Y)"
    ]);
    assert.equal(closed, 4);
    assert.deepEqual(
      [2, 3, 7].map((count) => {
        const { columns, rows } = new SnapshotSheet(count, 900);

        return [columns, rows];
      }),
      [[2, 1], [3, 1], [3, 3]]
    );
  });
});
