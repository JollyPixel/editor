// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Third-party Dependencies
import {
  composeBlockId,
  type ResolvedBlockDefinition
} from "@jolly-pixel/voxel.renderer";
import { SearchQuery } from "@jolly-pixel/ui";
import { BlocksetEntry } from "@jolly-pixel/asset.voxel-map/runtime";

// Import Internal Dependencies
import { BlockLibraryOrder } from "../../../../src/features/blocks/library/BlockLibraryOrder.ts";
import { BlockLibraryScope } from "../../../../src/features/blocks/library/BlockLibraryScope.ts";
import { BlockLibraryView } from "../../../../src/features/blocks/library/BlockLibraryView.ts";
import { ShownBlocks } from "../../../../src/features/blocks/library/ShownBlocks.ts";
import { createBlock } from "../../../helpers/blockSources.ts";

// CONSTANTS
const kStone = new BlocksetEntry({ id: "stone", slot: 1 }, null, "stone");
const kStoneSearch = new SearchQuery("stone");

function block(
  slot: number,
  localId: number,
  name: string
): ResolvedBlockDefinition {
  return createBlock({
    id: composeBlockId(slot, localId),
    name,
    properties: { stone: true }
  });
}

function names(
  blocks: readonly ResolvedBlockDefinition[]
): string[] {
  return blocks.map(({ name }) => name);
}

describe("BlockLibraryView", () => {
  const registry = [
    block(1, 1, "Stone"),
    block(2, 1, "Oak planks"),
    block(1, 2, "Mossy stone"),
    block(2, 2, "Stone bricks"),
    block(1, 3, "Glass")
  ];
  const usage = new Map([[registry[2].id, 5], [registry[3].id, 9], [registry[4].id, 5]]);

  it("applies its order, scope and search to the registry, left as it is", () => {
    const all = names(registry);
    const search = kStoneSearch;
    const order = BlockLibraryOrder.Usage;
    const scope = BlockLibraryScope.Active;

    for (const [changes, active, expected] of [
      [{}, kStone, all],
      [{ search }, kStone, ["Stone", "Mossy stone", "Stone bricks"]],
      [{ scope }, kStone, ["Stone", "Mossy stone", "Glass"]],
      [{ scope }, undefined, all],
      [{ order }, kStone, ["Stone bricks", "Mossy stone", "Glass", "Stone", "Oak planks"]],
      [{ order, scope, search }, kStone, ["Mossy stone", "Stone"]]
    ] as const) {
      assert.deepEqual(
        names(BlockLibraryView.Default.with(changes).apply(registry, active, usage)),
        expected,
        Object.keys(changes).join()
      );
    }
    assert.deepEqual(names(registry), all);
  });

  it("changes one setting and keeps the others", () => {
    const view = BlockLibraryView.Default
      .with({ search: kStoneSearch })
      .with({ order: BlockLibraryOrder.Usage })
      .with({ scope: BlockLibraryScope.Active })
      .with({});

    assert.equal(view.search, kStoneSearch);
    assert.equal(view.order, BlockLibraryOrder.Usage);
    assert.equal(view.scope, BlockLibraryScope.Active);
  });

  it("parses stored settings, falling back to the registry order of every blockset", () => {
    const { Registry, Usage } = BlockLibraryOrder;
    const { All, Active } = BlockLibraryScope;

    assert.deepEqual([Registry.reorderable, Usage.reorderable], [true, false]);
    for (const [value, order, scope] of [
      ["usage", Usage, All],
      ["registry", Registry, All],
      ["active", Registry, Active],
      ["all", Registry, All],
      [null, Registry, All]
    ] as const) {
      assert.equal(BlockLibraryOrder.parse(value), order);
      assert.equal(BlockLibraryScope.parse(value), scope);
    }
  });
});

describe("ShownBlocks", () => {
  const registry = ["s1", "w1", "s2", "w2", "s3"].map((name, index) => block(1, index + 1, name));
  const [s1, w1, s2, w2, s3] = registry;
  const stones = new ShownBlocks(registry, [s1, s2, s3]);

  it("drops a shown block next to the shown blocks around it in the registry", () => {
    const everything = new ShownBlocks(registry, [...registry]);
    const reordered = stones.update([w1, w2, s1, s2, s3], [s1, s2, s3]);
    assert.equal(reordered.blocks, stones.blocks);

    for (const [shown, moved, toIndex, expected] of [
      [everything, s1, 3, "w1 s2 w2 s1 s3"],
      [everything, s1, 4, "w1 s2 w2 s3 s1"],
      [stones, s3, 0, "s3 s1 w1 s2 w2"],
      [stones, s1, 1, "w1 s2 w2 s1 s3"],
      [stones, s1, 2, "w1 s2 w2 s3 s1"],
      [reordered, s3, 0, "w1 w2 s3 s1 s2"]
    ] as const) {
      const next = shown.registry.filter((entry) => entry !== moved);
      next.splice(shown.registryIndex({ id: moved.id, toIndex }), 0, moved);

      assert.equal(names(next).join(" "), expected);
    }
  });

  it("stays the same when neither the registry nor the shown blocks change", () => {
    assert.equal(stones.update(registry, [...stones.blocks]), stones);
  });
});
