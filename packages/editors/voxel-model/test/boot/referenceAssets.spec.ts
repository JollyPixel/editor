// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { AssetRecordData } from "@jolly-pixel/asset";
import { pixelArtDocumentKind } from "@jolly-pixel/asset.pixel-art/client";
import type { AssetPickOptions } from "@jolly-pixel/editor.host";

// Import Internal Dependencies
import { sessionReferenceAssets } from "#src/boot/referenceAssets.ts";

type ReferenceSession = Parameters<typeof sessionReferenceAssets>[0];

function createSource(
  ...records: Pick<AssetRecordData, "id" | "kind" | "path">[]
) {
  const picks: AssetPickOptions[] = [];
  const session = {
    catalog: {
      record: (id: string) => records.find((record) => record.id === id)
    },
    assets: {
      open: () => {
        throw new Error("Wrong kind");
      }
    },
    pickAsset: (options: AssetPickOptions) => {
      picks.push(options);

      return Promise.resolve(null);
    }
  } as unknown as ReferenceSession;

  return {
    picks,
    assets: sessionReferenceAssets(session, pixelArtDocumentKind())
  };
}

describe("sessionReferenceAssets", () => {
  test("reports an asset that cannot be opened instead of throwing", () => {
    const { assets } = createSource();

    const lease = assets.open({ id: "theme", kind: "sound" });

    assert.equal(lease.picture, null);
    assert.equal(lease.problem, "Wrong kind");
  });

  test("has an asset until it is gone or another kind", () => {
    const { assets } = createSource({
      id: "sheet",
      kind: "texture",
      path: "references/Knight sheet.png"
    });

    assert.equal(assets.has({ id: "sheet", kind: "texture" }), true);
    assert.equal(assets.has({ id: "sheet", kind: "pixelart" }), false);
    assert.equal(assets.has({ id: "gone", kind: "texture" }), false);
  });

  test("picks among pixel-art and images, without compressed textures", async() => {
    const { assets, picks } = createSource(
      { id: "sheet", kind: "texture", path: "references/sheet.png" },
      { id: "packed", kind: "texture", path: "textures/packed.KTX2" }
    );

    await assets.pick();
    const [{ kinds, accepts }] = picks;

    assert.deepEqual(Array.from(kinds, ({ kind }) => kind), ["pixelart", "texture"]);
    assert.equal(accepts?.({ id: "sheet", kind: "texture" }), true);
    assert.equal(accepts?.({ id: "packed", kind: "texture" }), false);
  });
});
