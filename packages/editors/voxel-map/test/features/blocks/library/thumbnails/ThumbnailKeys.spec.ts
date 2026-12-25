// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Internal Dependencies
import { ThumbnailKeys } from "../../../../../src/features/blocks/library/thumbnails/ThumbnailKeys.ts";
import {
  AtlasFixture,
  atlasTile,
  createBlock
} from "../../../../helpers/blockSources.ts";

// CONSTANTS
const kBlock = createBlock({ materialGroup: "gold" });

function setup() {
  const atlas = new AtlasFixture();
  const keys = new ThumbnailKeys(atlas.sources);

  return {
    atlas,
    keys,
    resolved: () => new Promise<string>((resolve) => {
      keys.once("resolved", resolve);
    })
  };
}

describe("ThumbnailKeys", () => {
  it("computes one key per block, atlas pixels and material group", async() => {
    const { atlas, keys } = setup();
    const seen = [await keys.compute(kBlock)];
    assert.match(seen[0] ?? "", /^[0-9a-f]{64}$/);
    assert.equal(await setup().keys.compute(kBlock), seen[0]);

    seen.push(await keys.compute(createBlock({ shapeId: "ramp" })));
    for (const metalness of [1, 0.5]) {
      atlas.materialGroups.define({
        id: "gold",
        metalness
      });
      seen.push(await keys.compute(kBlock));
    }
    atlas.repaint(() => 7);
    seen.push(await keys.compute(kBlock));

    assert.equal(new Set(seen).size, 5);
  });

  it("has no key without an atlas or its pixels", async() => {
    const { atlas, keys } = setup();
    const missing = {
      ...atlasTile(0),
      blocksetId: "missing"
    };
    assert.equal(await keys.compute(createBlock({ defaultTexture: missing })), null);

    atlas.repaint(null);
    assert.equal(await keys.compute(kBlock), null);
  });

  it("peeks at a key once it resolves, until the atlas or the subject is rebuilt", async() => {
    const { atlas, keys, resolved } = setup();
    const subject = { block: kBlock };
    assert.equal(keys.peek(subject), undefined);
    const before = await resolved();
    assert.equal(before, await keys.compute(kBlock));
    assert.equal(keys.peek(subject), before);
    assert.equal(keys.peek({ block: kBlock }), undefined);
    await resolved();

    atlas.repaint(() => 7);
    assert.equal(keys.peek(subject), undefined);
    const after = await resolved();
    assert.notEqual(after, before);
    assert.equal(keys.peek(subject), after);
  });
});
