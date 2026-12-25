// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Third-party Dependencies
import {
  CATALOG_CREATE,
  CATALOG_RENAME
} from "@jolly-pixel/asset-server/client";
import {
  composeBlockId,
  MaterialGroup
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import {
  blocksetRecord,
  MOSS_BLOCKSET,
  ROCK_BLOCKSET,
  TERRAIN_BLOCKSET,
  setupMapBlocksets
} from "../../helpers/mapBlocksets.ts";

// CONSTANTS
const kBoth = [TERRAIN_BLOCKSET, ROCK_BLOCKSET];
const kGrass = composeBlockId(1, 1);
const kRock = composeBlockId(2, 1);
const kWet = new MaterialGroup({
  id: "rock/wet",
  roughness: 0.2
});

function cube(
  id: number,
  name = `block-${id}`
) {
  return {
    id,
    name,
    shapeId: "cube" as const
  };
}

function setupRocks() {
  const session = setupMapBlocksets(kBoth);
  session.blocksets.defineBlock(cube(composeBlockId(2, 2)));
  session.blocksets.defineBlock(cube(composeBlockId(2, 3)));

  return session;
}

describe("MapBlocksets blocks", () => {
  it("projects each linked blockset into the document, and finds the owner of a block by its slot", () => {
    const { document, blocksets } = setupMapBlocksets(kBoth);

    assert.ok(blocksets.open("terrain"));
    assert.equal(blocksets.blocksetTileSize("terrain"), 16);
    assert.equal(document.blocksets.get("terrain")?.tileSize, 16);
    assert.deepEqual(document.blocks.get(kGrass)?.defaultTexture, {
      col: 0,
      row: 0,
      blocksetId: "terrain"
    });

    assert.equal(blocksets.findOwner(composeBlockId(2, 7))?.definition.id, "rock");
    assert.equal(blocksets.findOwner(composeBlockId(5, 1)), undefined);
    assert.equal(blocksets.nextBlockId("terrain"), composeBlockId(1, 2));
    assert.equal(blocksets.nextBlockId("missing"), undefined);
  });

  it("routes block writes to the owning blockset in its own space", () => {
    const { document, sources, blocksets, localIds } = setupMapBlocksets(kBoth);
    const id = composeBlockId(2, 3);

    assert.equal(blocksets.defineBlock({
      ...cube(id),
      materialGroup: "rock/wet",
      defaultTexture: { col: 1, row: 1, blocksetId: "rock" }
    }), true);

    const local = sources.opened.get("rock")?.blockset.blocks.get(3);
    assert.deepEqual(local?.defaultTexture, { col: 1, row: 1 });
    assert.equal(local?.materialGroup, "wet");
    assert.equal(document.blocks.get(id)?.materialGroup, "rock/wet");
    assert.deepEqual(localIds("terrain"), [1]);

    assert.equal(blocksets.removeBlock(id), true);
    assert.equal(document.blocks.has(id), false);
    assert.equal(blocksets.defineBlock(cube(composeBlockId(9, 1))), false);
  });

  it("routes material groups by their projected id", () => {
    const { document, sources, blocksets } = setupMapBlocksets(kBoth);

    assert.equal(blocksets.defineMaterialGroup(kWet), true);
    assert.equal(sources.opened.get("rock")?.blockset.materialGroups.get("wet")?.roughness, 0.2);
    assert.equal(document.materialGroups.get("rock/wet")?.roughness, 0.2);

    assert.equal(blocksets.renameMaterialGroup("rock/wet", "rock/dry"), true);
    assert.equal(document.materialGroups.has("rock/wet"), false);
    assert.equal(blocksets.removeMaterialGroup("rock/dry"), true);
    assert.equal(document.materialGroups.has("rock/dry"), false);
    assert.equal(blocksets.defineMaterialGroup(new MaterialGroup({ id: "loose" })), false);
  });

  it("maps a document position onto the blockset order when moving a block", () => {
    const { document, blocksets, localIds } = setupRocks();
    function findPosition(
      id: number
    ): number {
      return [...document.blocks].findIndex((block) => block.id === id);
    }

    for (const [moved, target, expected] of [
      [3, 1, [3, 1, 2]],
      [3, 2, [1, 2, 3]],
      [2, 1, [2, 1, 3]]
    ] as const) {
      const position = findPosition(composeBlockId(2, target));

      assert.equal(blocksets.moveBlock(composeBlockId(2, moved), position), true);
      assert.deepEqual(localIds("rock"), expected, `${moved} onto ${target}`);
      assert.equal(findPosition(composeBlockId(2, moved)), position);
    }
  });

  it("duplicates a block with its tiles right after the source", () => {
    const { document, blocksets, localIds } = setupRocks();
    const source = composeBlockId(2, 2);
    blocksets.defineBlock({
      ...cube(source, "b"),
      materialGroup: "rock/wet",
      defaultTexture: { col: 1, row: 1, blocksetId: "rock" },
      faceTextures: { top: { col: 2, row: 0, blocksetId: "rock" } }
    });

    const id = blocksets.duplicateBlock(source);

    assert.equal(id, composeBlockId(2, 4));
    assert.deepEqual(document.blocks.get(id), {
      ...document.blocks.get(source),
      id,
      name: "b copy"
    });
    assert.deepEqual(localIds("rock"), [1, 2, 4, 3]);

    for (const unknown of [composeBlockId(2, 9), composeBlockId(5, 1)]) {
      assert.equal(blocksets.duplicateBlock(unknown), null);
    }
    assert.equal([...document.blocks].length, 5);
  });

  it("resizes the tiles of a linked blockset and finds a free one", () => {
    const { document, blocksets } = setupMapBlocksets();
    assert.deepEqual(blocksets.freeTile("terrain", undefined), { col: 1, row: 0 });
    assert.equal(blocksets.freeTile("missing", undefined), undefined);

    assert.equal(blocksets.resizeTiles("terrain", 32), true);
    assert.equal(blocksets.blocksetTileSize("terrain"), 32);
    assert.equal(document.blocks.get(kGrass)?.defaultTexture?.size, 16);
    assert.equal(blocksets.resizeTiles("missing", 32), false);
  });
});

describe("MapBlocksets links", () => {
  it("takes the blocks of an unlinked blockset out, not those of one taking over its slot", () => {
    const { document, sources, blocksets, relink } = setupMapBlocksets(kBoth);
    let changes = 0;
    blocksets.subscribe("change", () => changes++);

    relink([TERRAIN_BLOCKSET]);

    assert.deepEqual(sources.released, ["asset-rock"]);
    assert.equal(document.blocks.has(kRock), false);
    assert.equal(document.blocks.has(kGrass), true);
    assert.equal(blocksets.open("rock"), undefined);
    assert.equal(changes, 1);

    relink([MOSS_BLOCKSET]);

    assert.equal(blocksets.open("terrain"), undefined);
    assert.ok(blocksets.open("moss"));
    assert.equal(document.blocks.get(kGrass)?.defaultTexture?.blocksetId, "moss");
  });

  it("builds the pixel islands of a linked blockset until it is unlinked", () => {
    const { sources, relink } = setupMapBlocksets();
    const pixels = sources.pixels.get("terrain");

    const regions = Array.from(pixels?.islandFaces?.() ?? [], ({ regionId }) => regionId);
    assert.deepEqual([...new Set(regions)], ["block-1"]);

    relink([]);
    assert.equal(pixels?.islandFaces, null);
  });

  it("labels its entries from the catalog and relabels on a catalog change", () => {
    const { catalog, blocksets } = setupMapBlocksets();
    const [{ assetId, label }] = blocksets.entries;
    assert.deepEqual([assetId, label], ["asset-terrain", "terrain"]);

    catalog.list = [blocksetRecord("asset-terrain", "granite")];
    catalog.emit("change");

    assert.equal(blocksets.entries[0].label, "granite");
  });

  it("activates the first blockset and ignores an unknown one", () => {
    const { blocksets, relink } = setupMapBlocksets(kBoth);
    const changes: Array<string | null> = [];
    blocksets.subscribe("activeChange", (blocksetId) => changes.push(blocksetId));
    assert.equal(blocksets.activeBlocksetId, "terrain");

    blocksets.activeBlocksetId = "missing";
    blocksets.activeBlocksetId = "rock";
    assert.equal(blocksets.active?.id, "rock");

    relink([TERRAIN_BLOCKSET]);
    assert.deepEqual(changes, ["rock", "terrain"]);
  });

  it("links a catalog asset under a fresh id and activates it, unless the map refuses", () => {
    const { document, blocksets } = setupMapBlocksets();
    const refused: string[] = [];
    blocksets.subscribe("linkRefused", (assetId) => refused.push(assetId));

    assert.deepEqual(
      blocksets.linkableAssets().map((record) => record.id),
      ["asset-moss", "asset-rock"]
    );
    assert.equal(blocksets.link("asset-rock"), "generated-0");
    assert.equal(document.blocksets.get("generated-0")?.asset?.id, "asset-rock");
    assert.equal(blocksets.activeBlocksetId, "generated-0");

    document.addBlockset = () => false;
    assert.equal(blocksets.link("asset-moss"), null);
    assert.deepEqual(refused, ["asset-moss"]);
    assert.equal(blocksets.activeBlocksetId, "generated-0");
  });
});

describe("MapBlocksets access", () => {
  it("refuses the writes a blockset room only lets its role read", () => {
    const { sources, blocksets } = setupMapBlocksets(kBoth);
    let changes = 0;
    blocksets.on("change", () => changes++);

    sources.rooms.get("rock")?.admit({
      "block-defined": "read",
      "block-removed": "read",
      "block-moved": "read",
      "tile-size-updated": "read"
    });

    assert.equal(changes, 1);
    assert.equal(blocksets.access("rock").has("blocks"), false);
    assert.equal(blocksets.access("rock").has("materials"), true);
    assert.deepEqual(blocksets.entriesGranting("blocks").map((entry) => entry.id), ["terrain"]);
    assert.deepEqual([kGrass, kRock].map((id) => blocksets.canEditBlock(id)), [true, false]);
    assert.equal(blocksets.defineBlock(cube(composeBlockId(2, 3))), false);
    assert.equal(blocksets.duplicateBlock(kRock), null);
    assert.equal(blocksets.removeBlock(kRock), false);
    assert.equal(blocksets.defineBlock(cube(composeBlockId(1, 3))), true);
    assert.equal(blocksets.defineMaterialGroup(kWet), true);
    assert.equal(blocksets.resizeTiles("rock", 32), false);
  });

  it("creates and renames a blockset asset only with the catalog right", async() => {
    const { catalog, blocksets } = setupMapBlocksets();
    const moss = {
      name: " moss ",
      tileSize: 16,
      cols: 4,
      rows: 4
    };
    let changes = 0;

    assert.equal(await blocksets.create(moss), "generated-0");
    await blocksets.rename("terrain", " grass ");
    await blocksets.rename("terrain", "  ");
    await blocksets.rename("terrain", "terrain");
    const calls = [
      "create blocksets/moss.blockset.json",
      "rename asset-terrain blocksets/grass.blockset.json"
    ];
    assert.deepEqual(catalog.calls, calls);

    blocksets.on("change", () => changes++);
    catalog.refuse(CATALOG_CREATE, CATALOG_RENAME);
    assert.equal(changes, 1);
    assert.equal(blocksets.creatable, false);
    assert.equal(blocksets.renamable("terrain"), false);
    assert.equal(await blocksets.create(moss), null);
    await blocksets.rename("terrain", "grass");
    assert.deepEqual(catalog.calls, calls);
  });
});
