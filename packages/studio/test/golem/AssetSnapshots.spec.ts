// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { STUDIO_SNAPSHOT_TIMEOUT_MS } from "@jolly-pixel/server";
import { decodeBase64 } from "@jolly-pixel/utils";

// Import Internal Dependencies
import { AssetSnapshots } from "../../src/golem/AssetSnapshots.ts";
import {
  SnapshotSheet,
  type SnapshotTile
} from "../../src/golem/SnapshotSheet.ts";

function setup() {
  const asked: unknown[] = [];
  const composed: SnapshotTile[][] = [];
  const snapshots = new AssetSnapshots({
    editors: {
      shows: (assetId) => assetId === "map-1",
      snapshot: async(assetId, request) => {
        asked.push({ editor: assetId, ...request });

        return Uint8Array.of(0);
      }
    },
    previews: {
      render: async(assetId, options) => {
        asked.push({ preview: assetId, ...options });

        return options.views.map((view, index) => {
          return {
            view,
            image: Uint8Array.of(index + 1)
          };
        });
      }
    },
    sheet: (count, size) => {
      return {
        cell: size / count,
        compose: async(tiles) => {
          composed.push([...tiles]);

          return {
            bytes: Uint8Array.of(9, 9),
            width: size,
            height: size / count
          };
        }
      };
    }
  });

  return { snapshots, asked, composed };
}

describe("AssetSnapshots", () => {
  test("shows the open editor, or else an iso view, when no view is asked for", async() => {
    const { snapshots, asked } = setup();

    const editor = await snapshots.take("map-1", undefined, 512);
    const { data, ...framed } = await snapshots.take("model-1", undefined, 512);

    assert.deepEqual(asked, [
      { editor: "map-1", size: 512, timeoutMs: STUDIO_SNAPSHOT_TIMEOUT_MS },
      { preview: "model-1", views: ["iso"], size: 512 }
    ]);
    assert.deepEqual(editor.views, ["editor"]);
    assert.deepEqual(framed, {
      type: "image/png",
      width: 512,
      height: 512,
      views: ["iso"]
    });
    assert.deepEqual(decodeBase64(data), Uint8Array.of(9, 9));
  });

  test("renders every framed view in one preview, in the order asked, without repeats", async() => {
    const { snapshots, asked, composed } = setup();

    const sheet = await snapshots.take("map-1", ["top", "editor", "front", "top"], 900);

    assert.deepEqual(asked, [
      { editor: "map-1", size: 300, timeoutMs: STUDIO_SNAPSHOT_TIMEOUT_MS },
      { preview: "map-1", views: ["top", "front"], size: 300 }
    ]);
    assert.deepEqual(sheet.views, ["top", "editor", "front"]);
    assert.deepEqual(composed, [[
      { view: "top", image: Uint8Array.of(1) },
      { view: "editor", image: Uint8Array.of(0) },
      { view: "front", image: Uint8Array.of(2) }
    ]]);
  });
});

describe("SnapshotSheet", () => {
  test("lays up to three views in a row, more in a near-square grid", () => {
    for (const [count, columns, rows, cell, width, height] of [
      [1, 1, 1, 1024, 1024, 1024],
      [2, 2, 1, 512, 1024, 512],
      [3, 3, 1, 341, 1023, 341],
      [4, 2, 2, 512, 1024, 1024],
      [5, 3, 2, 341, 1023, 682],
      [7, 3, 3, 341, 1023, 1023]
    ]) {
      const sheet = new SnapshotSheet(count, 1024);

      assert.deepEqual(
        [sheet.columns, sheet.rows, sheet.cell, sheet.width, sheet.height],
        [columns, rows, cell, width, height],
        `${count} views`
      );
    }
  });

  test("places cells row by row", () => {
    const sheet = new SnapshotSheet(5, 900);

    assert.deepEqual([0, 2, 3, 4].map((index) => sheet.cellAt(index)), [
      { x: 0, y: 0 },
      { x: 600, y: 0 },
      { x: 0, y: 300 },
      { x: 300, y: 300 }
    ]);
  });
});
