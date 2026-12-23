// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Internal Dependencies
import {
  AssetCatalog,
  AssetId,
  AssetRecord,
  AssetReference,
  AssetType
} from "../src/index.ts";

// CONSTANTS
const kManifest = {
  version: 1,
  assets: [
    {
      id: "hero",
      kind: "model",
      path: "project:/models/hero.glb",
      revision: "sha256:abc"
    },
    {
      id: "theme",
      kind: "audio",
      path: "project:/audio/theme.ogg"
    },
    {
      id: "villain",
      kind: "model",
      path: "project:/models/villain.glb"
    }
  ]
};

describe("AssetCatalog", () => {
  test("round-trips a manifest in insertion order", () => {
    const catalog = AssetCatalog.parse(kManifest);

    assert.deepEqual(catalog.toJSON(), kManifest);
    assert.deepEqual(
      Array.from(new AssetCatalog(catalog)),
      kManifest.assets.map((record) => new AssetRecord(record))
    );
  });

  test("rejects malformed manifests with a $ZodError", () => {
    const cases: unknown[] = [
      null,
      [],
      { assets: [] },
      { version: "1", assets: [] },
      { version: 1 },
      { version: 1, assets: {} },
      { version: 1, assets: [{ id: "hero", kind: "model" }] }
    ];

    for (const input of cases) {
      assert.throws(
        () => AssetCatalog.parse(input),
        { name: "$ZodError" },
        JSON.stringify(input)
      );
    }
  });

  test("rejects unsupported versions before reading assets", () => {
    assert.throws(
      () => AssetCatalog.parse({ version: 2 }),
      { name: "UnsupportedAssetManifestError", version: 2 }
    );
  });

  test("looks records up by id, path and kind", () => {
    const catalog = AssetCatalog.parse(kManifest);
    const [hero, theme, villain] = catalog;

    assert.equal(catalog.get("hero"), hero);
    assert.equal(catalog.find(new AssetId("theme")), theme);
    assert.equal(catalog.findByPath("project:/models/villain.glb"), villain);
    assert.deepEqual(Array.from(catalog.byKind("model")), [hero, villain]);

    assert.equal(catalog.find("missing"), undefined);
    assert.equal(catalog.findByPath("project:/missing.glb"), undefined);
    assert.deepEqual(Array.from(catalog.byKind("texture")), []);
    assert.throws(
      () => catalog.get("missing"),
      { name: "AssetNotFoundError", id: new AssetId("missing") }
    );
  });

  test("adds a new id, replaces an existing one and removes it", () => {
    const [hero] = AssetCatalog.parse(kManifest);
    const moved = new AssetRecord({
      id: "hero",
      kind: "model",
      path: "project:/characters/hero.glb"
    });
    const catalog = new AssetCatalog().set(hero);

    assert.throws(
      () => catalog.add(moved),
      { name: "AssetAlreadyExistsError", id: hero.id }
    );
    assert.equal(catalog.get("hero"), hero);

    catalog.set(moved);
    assert.equal(catalog.size, 1);
    assert.equal(catalog.remove("hero"), moved);
    assert.equal(catalog.has("hero"), false);
    assert.equal(catalog.size, 0);
    assert.throws(() => catalog.remove("hero"), { name: "AssetNotFoundError" });
  });

  test("resolves a reference only to a record of its kind", () => {
    const catalog = AssetCatalog.parse(kManifest);
    const model = new AssetType("model");
    const audio = new AssetType("audio");

    assert.equal(
      catalog.resolve(new AssetReference("hero", model)),
      catalog.get("hero")
    );
    assert.throws(
      () => catalog.resolve(new AssetReference("hero", audio)),
      {
        name: "AssetKindMismatchError",
        id: new AssetId("hero"),
        expectedKind: audio.kind,
        actualKind: model.kind
      }
    );
  });
});
