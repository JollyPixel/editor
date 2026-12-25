// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import type { AssetRecordData } from "@jolly-pixel/asset";
import { pixelArtDocumentKind } from "@jolly-pixel/asset.pixel-art/client";
import type { AssetPickOptions } from "@jolly-pixel/editor.host";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import { sessionReferenceAssets } from "#src/boot/referenceAssets.ts";

type ReferenceSession = Parameters<typeof sessionReferenceAssets>[0];

function createSource() {
  const records: Pick<AssetRecordData, "id" | "kind" | "path">[] = [
    { id: "sheet", kind: "texture", path: "references/sheet.png" },
    { id: "packed", kind: "texture", path: "textures/packed.KTX2" }
  ];
  const picks: AssetPickOptions[] = [];
  const created: unknown[][] = [];
  const catalog = Object.assign(new Emitter<Record<"change" | "rights", () => void>>(), {
    record: (id: string) => records.find((record) => record.id === id),
    can: (action: string) => action === "catalog:create",
    create: (...asset: unknown[]) => {
      created.push(asset);

      return Promise.resolve("new");
    }
  });
  const session = {
    catalog,
    assets: {
      open: () => {
        throw new Error("Wrong kind");
      }
    },
    pickAsset: (options: AssetPickOptions) => {
      picks.push(options);

      return Promise.resolve(null);
    }
  };

  return {
    picks,
    catalog,
    created,
    assets: sessionReferenceAssets(session as unknown as ReferenceSession, pixelArtDocumentKind())
  };
}

describe("sessionReferenceAssets", () => {
  test("reports an asset that cannot be opened instead of throwing", () => {
    const { picture, problem } = createSource().assets.open({ id: "theme", kind: "sound" });

    assert.deepEqual([picture, problem], [null, "Wrong kind"]);
  });

  test("has an asset until it is gone or another kind", () => {
    const { assets } = createSource();

    assert.equal(assets.has({ id: "sheet", kind: "texture" }), true);
    assert.equal(assets.has({ id: "sheet", kind: "pixelart" }), false);
    assert.equal(assets.has({ id: "gone", kind: "texture" }), false);
  });

  test("picks among pixel-art and images, without compressed textures", async() => {
    const { assets, picks } = createSource();

    await assets.pick();
    const [{ kinds, accepts }] = picks;

    assert.deepEqual(Array.from(kinds, ({ kind }) => kind), ["pixelart", "texture"]);
    assert.equal(accepts?.({ id: "sheet", kind: "texture" }), true);
    assert.equal(accepts?.({ id: "packed", kind: "texture" }), false);
  });

  test("imports the picked file as a texture asset, or nothing when cancelled", async(t) => {
    const { assets, created } = createSource();
    const file = new File([Uint8Array.of(1, 2)], "knight.png");
    const files: File[] = [];
    t.mock.method(HTMLInputElement.prototype, "click", function click(this: HTMLInputElement) {
      Object.defineProperty(this, "files", { value: [...files] });
      this.dispatchEvent(new Event(files.length === 0 ? "cancel" : "change"));
    });

    assert.equal(await assets.importImage(), null);
    assert.deepEqual(created, []);
    files.push(file);
    assert.deepEqual(await assets.importImage(), { id: "new", kind: "texture" });
    await setImmediate();
    assert.deepEqual(created, [[
      "references/knight.png",
      Uint8Array.of(1, 2),
      { kind: "texture", onConflict: "suffix" }
    ]]);
  });

  test("tells about catalog and rights changes until unsubscribed", () => {
    const { assets, catalog } = createSource();
    let changes = 0;
    const unsubscribe = assets.subscribe(() => changes++);

    catalog.emit("change");
    catalog.emit("rights");
    unsubscribe();
    catalog.emit("change");
    catalog.emit("rights");

    assert.equal(changes, 2);
  });
});
