// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { BlocksetAtlases } from "../../../src/view/atlases/index.ts";
import { AtlasAverages } from "../../../src/view/atlases/AtlasAverages.ts";
import {
  MISSING_BLOCKSET_ID,
  type BlocksetDefinition
} from "../../../src/document/blocksets/index.ts";
import {
  mockTexture,
  readableTexture
} from "../../helpers/mockTexture.ts";
import {
  makeAtlasDef,
  registerAtlas
} from "../../helpers/atlas.ts";

function countingTexture() {
  const texture = mockTexture();
  const counter = { texture, disposed: 0 };
  texture.dispose = () => {
    counter.disposed++;
  };

  return counter;
}

function makeAtlases(
  ...ids: string[]
): BlocksetAtlases {
  const atlases = new BlocksetAtlases();
  for (const id of ids) {
    atlases.blocksets.add(makeAtlasDef({ id }));
  }

  return atlases;
}

describe("BlocksetAtlases.registerTexture", () => {
  it("throws for an undeclared blockset without declaring it", () => {
    const atlases = makeAtlases();
    assert.throws(
      () => atlases.registerTexture("terrain", mockTexture()),
      /blockset "terrain" is not declared/
    );
    assert.equal(atlases.blocksets.size, 0);
  });

  it("builds the atlas from the declared definition under a new version", () => {
    const atlases = makeAtlases();
    atlases.blocksets.add({ id: "auto", src: "auto.png", tileSize: 16 });
    const { version } = atlases;
    const atlas = atlases.registerTexture("auto", mockTexture(64, 32));
    assert.equal(atlases.requireLoadedAtlas("auto"), atlas);
    assert.deepEqual([atlas.def.cols, atlas.def.rows], [4, 2]);
    assert.ok(atlases.version > version);
  });

  it("disposes the textures it replaces, not those it is handed again", () => {
    const atlases = makeAtlases("atlas");
    const [texture, normal] = [countingTexture(), countingTexture()];
    atlases.registerTexture("atlas", texture.texture, normal.texture);
    atlases.registerTexture("atlas", texture.texture, normal.texture);
    assert.deepEqual([texture.disposed, normal.disposed], [0, 0]);
    assert.equal(atlases.requireLoadedAtlas().normal, normal.texture);
    atlases.registerTexture("atlas", texture.texture);
    assert.deepEqual([texture.disposed, normal.disposed], [0, 1]);
    assert.equal(atlases.requireLoadedAtlas().normal, null);
    atlases.registerTexture("atlas", mockTexture());
    assert.deepEqual([texture.disposed, normal.disposed], [1, 1]);
  });
});

describe("BlocksetAtlases lookups", () => {
  it("resolves an ID, or the first blockset without one", () => {
    const atlases = makeAtlases();
    const atlas = registerAtlas(atlases);
    const extras = registerAtlas(atlases, makeAtlasDef({ id: "extras" }));
    assert.equal(atlases.defaultBlocksetId, "atlas");
    for (const [id, expected] of [
      [undefined, atlas],
      ["atlas", atlas],
      ["extras", extras]
    ] as const) {
      assert.equal(atlases.get(id), expected);
      assert.equal(atlases.requireLoadedAtlas(id), expected);
      assert.equal(atlases.resolveAtlas(id), expected);
    }
    assert.equal(atlases.get("unknown"), undefined);
    assert.throws(
      () => atlases.requireLoadedAtlas("unknown"),
      /blockset "unknown" is not loaded/
    );
  });

  it("finds nothing while a declared blockset has no texture", () => {
    const atlases = makeAtlases("later");
    assert.equal(atlases.defaultBlocksetId, "later");
    assert.equal(atlases.get("later"), undefined);
    assert.equal(atlases.resolveAtlas("later"), undefined);
    assert.equal(makeAtlases().get(), undefined);
    assert.throws(() => makeAtlases().requireLoadedAtlas(), /no blocksets have been loaded/);
  });

  it("falls back to one shared missing atlas, red with a white cross", () => {
    const atlases = makeAtlases();
    const { version } = atlases;
    const missing = atlases.resolveAtlas("gone");
    assert.ok(missing);
    assert.equal(missing.def.id, MISSING_BLOCKSET_ID);
    assert.deepEqual([missing.def.cols, missing.def.rows], [1, 1]);
    assert.equal(atlases.resolveAtlas(), missing);
    assert.equal(atlases.resolveAtlas(MISSING_BLOCKSET_ID), missing);
    assert.equal(atlases.version, version);
    const { data, width } = missing.texture.image as ImageData;
    const colors = [0, width - 1, width / 2].map((x) => [...data.subarray(x * 4, (x + 1) * 4)]);
    assert.deepEqual(colors, [[255, 255, 255, 255], [255, 255, 255, 255], [255, 23, 68, 255]]);
  });
});

describe("BlocksetAtlases.syncAtlases", () => {
  it("drops and disposes the atlas of an undeclared blockset", () => {
    const atlases = makeAtlases("a", "b");
    const [texture, normal] = [countingTexture(), countingTexture()];
    atlases.registerTexture("a", texture.texture, normal.texture);
    atlases.registerTexture("b", mockTexture());
    const { version } = atlases;
    assert.deepEqual(atlases.syncAtlases(), []);
    assert.equal(atlases.version, version);
    atlases.blocksets.remove("a");
    assert.deepEqual(atlases.syncAtlases(), ["a"]);
    assert.equal(atlases.get("a"), undefined);
    assert.equal(atlases.defaultBlocksetId, "b");
    assert.deepEqual([texture.disposed, normal.disposed], [1, 1]);
  });

  it("rebuilds the atlas of a new tile size from the same textures", () => {
    const def: BlocksetDefinition = { id: "a", src: "a.png", tileSize: 16 };
    const atlases = makeAtlases();
    atlases.blocksets.add(def);
    const [texture, normal] = [countingTexture(), countingTexture()];
    atlases.registerTexture("a", texture.texture, normal.texture);
    atlases.blocksets.declare({ ...def, tileSize: 32 });
    assert.deepEqual(atlases.syncAtlases(), ["a"]);
    const atlas = atlases.requireLoadedAtlas("a");
    assert.deepEqual([atlas.def.tileSize, atlas.def.cols], [32, 2]);
    assert.equal(atlas.texture, texture.texture);
    assert.equal(atlas.normal, normal.texture);
    assert.deepEqual([texture.disposed, normal.disposed], [0, 0]);
  });
});

describe("BlocksetAtlases textures", () => {
  it("disposes every texture but keeps the declarations it does not own", () => {
    const atlases = makeAtlases("atlas");
    const [texture, normal] = [countingTexture(), countingTexture()];
    atlases.registerTexture("atlas", texture.texture, normal.texture);
    atlases.dispose();
    assert.deepEqual([texture.disposed, normal.disposed], [1, 1]);
    assert.equal(atlases.get("atlas"), undefined);
    assert.ok(atlases.blocksets.has("atlas"));
  });

  it("rebuilds the average tables of updated textures", () => {
    const atlases = makeAtlases();
    const data = new Uint8Array(4);
    const texture = readableTexture(1, 1, data);
    registerAtlas(atlases, makeAtlasDef(), texture);
    const table = AtlasAverages.fromTexture(texture);
    assert.ok(table);
    data.fill(255);
    texture.needsUpdate = true;
    atlases.refreshAverages();
    assert.equal(table.refresh(), false);
    assert.equal(table.average(0, 0, 1, 1)[0], 1);
  });
});
