// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { BlockRegistry } from "../../../src/document/blocks/BlockRegistry.ts";
import { BlockShapeRegistry } from "../../../src/document/blocks/shape/BlockShapeRegistry.ts";
import { MaterialGroupList } from "../../../src/document/materials/index.ts";
import { BlockLightSources } from "../../../src/view/lighting/BlockLightSources.ts";
import { LightFalloff } from "../../../src/view/lighting/LightFalloff.ts";
import {
  grayLight,
  LIGHT_OPAQUE,
  packLight
} from "../../../src/view/lighting/packedLight.ts";
import { makeBlockDef } from "../../helpers/blocks.ts";

// CONSTANTS
const kStone = 1;
const kSlab = 2;
const kCutout = 3;
const kLava = 4;
const kLamp = 5;

function makeSources() {
  const materialGroups = new MaterialGroupList([
    { id: "lava", lightLevel: 10, emissive: "#ff8000" },
    { id: "lamp", lightLevel: 15 }
  ]);
  const sources = new BlockLightSources({
    blocks: new BlockRegistry([
      makeBlockDef(kStone, "cube"),
      makeBlockDef(kSlab, "slabBottom"),
      makeBlockDef(kCutout, "cube", { alphaMode: "mask" }),
      makeBlockDef(kLava, "cube", { materialGroup: "lava" }),
      makeBlockDef(kLamp, "cube", { materialGroup: "lamp" })
    ]),
    shapes: BlockShapeRegistry.createDefault(),
    materialGroups
  });

  return { sources, materialGroups };
}

describe("BlockLightSources", () => {
  it("blocks light with opaque full cubes only", () => {
    const { sources } = makeSources();
    const opaque = [kStone, kSlab, kCutout, kLava, 99].filter(
      (id) => (sources.resolveFlags(id) & LIGHT_OPAQUE) !== 0
    );
    assert.deepEqual(opaque, [kStone, kLava]);
  });

  it("emits the group light level in its emissive hue, white when black", () => {
    const { sources, materialGroups } = makeSources();
    assert.equal(sources.emits, true);
    assert.deepEqual(
      [kStone, kLava, kLamp].map((id) => sources.resolveEmission(id)),
      [0, packLight(10, 6, 0), grayLight(15)]
    );
    materialGroups.define({ id: "lava", lightLevel: 10, emissive: "#ff8000", roughness: 0.2 });
    assert.equal(sources.refresh(), false);
    materialGroups.define({ id: "lava" });
    materialGroups.define({ id: "lamp" });
    assert.equal(sources.refresh(), true);
    assert.equal(sources.resolveEmission(kLava), 0);
    assert.equal(sources.emits, false);
  });

  it("reports whether a new falloff changes what tinted blocks emit", () => {
    const { sources } = makeSources();
    const lava = sources.resolveEmission(kLava);
    assert.equal(sources.switchFalloff(LightFalloff.WIDE), false);
    assert.equal(sources.switchFalloff(LightFalloff.FOCUSED), true);
    assert.equal(sources.falloff, LightFalloff.FOCUSED);
    assert.notEqual(sources.resolveEmission(kLava), lava);
    assert.equal(sources.resolveEmission(kLamp), grayLight(15));
  });
});
