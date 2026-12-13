// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { SnapshotRequest } from "@jolly-pixel/editor.host";
import { STUDIO_SNAPSHOT_TIMEOUT_MS } from "@jolly-pixel/server";
import { decodeBase64 } from "@jolly-pixel/utils";

// Import Internal Dependencies
import {
  AssetSnapshots,
  type SnapshotComposer
} from "../../src/golem/AssetSnapshots.ts";
import type { SnapshotTile } from "../../src/golem/SnapshotSheet.ts";
import type { PreviewRenderOptions } from "../../src/preview/PreviewQueue.ts";

function setup(
  open: string[]
) {
  const asked: unknown[] = [];
  const composed: { count: number; size: number; tiles: SnapshotTile[]; }[] = [];
  const snapshots = new AssetSnapshots({
    editors: {
      shows: (assetId) => open.includes(assetId),
      snapshot: (assetId: string, request: SnapshotRequest) => {
        asked.push({ editor: assetId, ...request });

        return Promise.resolve(Uint8Array.of(0));
      }
    },
    previews: {
      render: (assetId: string, options: PreviewRenderOptions) => {
        asked.push({ preview: assetId, ...options });

        return Promise.resolve(options.views.map((view, index) => {
          return {
            view,
            image: Uint8Array.of(index + 1)
          };
        }));
      }
    },
    sheet: (count, size): SnapshotComposer => {
      return {
        cell: size / count,
        compose: (tiles) => {
          composed.push({ count, size, tiles: [...tiles] });

          return Promise.resolve({ bytes: Uint8Array.of(9, 9), width: size, height: size / count });
        }
      };
    }
  });

  return { snapshots, asked, composed };
}

describe("AssetSnapshots", () => {
  test("shows the open editor, or else an iso view, when no view is asked for", async() => {
    const { snapshots, asked } = setup(["map-1"]);

    const editor = await snapshots.take("map-1", undefined, 512);
    const framed = await snapshots.take("model-1", undefined, 512);

    assert.deepEqual(asked, [
      { editor: "map-1", size: 512, timeoutMs: STUDIO_SNAPSHOT_TIMEOUT_MS },
      { preview: "model-1", views: ["iso"], size: 512 }
    ]);
    assert.deepEqual(editor.views, ["editor"]);
    assert.deepEqual(framed.views, ["iso"]);
    assert.equal(framed.type, "image/png");
    assert.deepEqual(decodeBase64(framed.data), Uint8Array.of(9, 9));
    assert.deepEqual([framed.width, framed.height], [512, 512]);
  });

  test("renders every framed view in one preview, in the order asked, without repeats", async() => {
    const { snapshots, asked, composed } = setup(["map-1"]);

    const sheet = await snapshots.take("map-1", ["top", "editor", "front", "top"], 900);

    assert.deepEqual(asked, [
      { editor: "map-1", size: 300, timeoutMs: STUDIO_SNAPSHOT_TIMEOUT_MS },
      { preview: "map-1", views: ["top", "front"], size: 300 }
    ]);
    assert.deepEqual(sheet.views, ["top", "editor", "front"]);
    assert.deepEqual(composed[0]?.tiles, [
      { view: "top", image: Uint8Array.of(1) },
      { view: "editor", image: Uint8Array.of(0) },
      { view: "front", image: Uint8Array.of(2) }
    ]);
  });
});
