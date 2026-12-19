// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  createTextureHarness,
  readRegionId,
  stackedAt
} from "./textureHarness.ts";

function bound() {
  const harness = createTextureHarness();
  const block = harness.addBlock({ uv: stackedAt(0) });
  const other = harness.addBlock({ uv: stackedAt(32) });

  return {
    ...harness,
    block,
    other,
    regionId: readRegionId(block),
    otherRegionId: readRegionId(other)
  };
}

describe("BlockTextures visibility", () => {
  test("hides the UV region of a hidden block and shows it again with the block", () => {
    const { blocks, uv, block, regionId, otherRegionId } = bound();
    uv.showAll = true;

    blocks.changeVisibility([block.uuid], false);

    assert.deepEqual(
      [uv.isVisible(regionId), uv.isVisible(otherRegionId)],
      [false, true]
    );

    blocks.changeVisibility([block.uuid], true);

    assert.equal(uv.isVisible(regionId), true);
  });

  test("keeps the region of a hidden block hidden while the block is selected", () => {
    const { blocks, selection, uv, block, regionId } = bound();
    uv.showAll = true;
    blocks.changeVisibility([block.uuid], false);

    selection.select(block.uuid);

    assert.equal(uv.selectedRegionId, regionId);
    assert.equal(uv.isVisible(regionId), false);
  });

  test("shows only the regions of the blocks left visible", () => {
    const { blocks, uv, other, regionId, otherRegionId } = bound();
    uv.showAll = true;

    blocks.showOnly([other.uuid]);

    assert.deepEqual([...uv.hiddenIds], [regionId]);
    assert.equal(uv.isVisible(otherRegionId), true);
  });

  test("shows the region of a block added while others are hidden and forgets removed blocks", () => {
    const { document, blocks, uv, block, addBlock } = bound();
    uv.showAll = true;
    blocks.changeVisibility([block.uuid], false);

    const added = addBlock({ uv: stackedAt(64) });
    assert.equal(uv.isVisible(readRegionId(added)), true);

    document.remove(block.uuid);
    assert.deepEqual([...uv.hiddenIds], []);
  });

  test("shows every region once disposed", () => {
    const { blocks, uv, block, regionId, textures } = bound();
    uv.showAll = true;
    blocks.changeVisibility([block.uuid], false);

    textures.dispose();

    assert.equal(uv.isVisible(regionId), true);
  });
});
