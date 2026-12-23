// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { BlockLightField } from "../../../src/view/lighting/BlockLightField.ts";
import { lightChunkKey } from "../../../src/view/lighting/LightGrid.ts";
import {
  LIGHT_OPAQUE,
  lightChannel
} from "../../../src/view/lighting/packedLight.ts";
import { makeBlockDef } from "../../helpers/blocks.ts";
import { clearAllDirty } from "../../helpers/world.ts";
import {
  GLASS_ID,
  GLOW_ID,
  litWorld,
  SLAB_ID,
  STONE_ID
} from "../../helpers/lighting/litWorld.ts";

// CONSTANTS
const kOrigin = { x: 0, y: 0, z: 0 };

function makeLitField(
  options?: Parameters<typeof litWorld>[0]
) {
  const lit = litWorld(options);
  lit.place(kOrigin, GLOW_ID);

  return { ...lit, changed: lit.field.update() };
}

function cellAt(
  field: BlockLightField,
  ...[x, y = 0, z = 0]: [x: number, y?: number, z?: number]
): number {
  const row = new Uint16Array(1);
  field.copyRow(x, y, z, row);

  return row[0];
}

function rgbAt(
  field: BlockLightField,
  x: number
): number[] {
  const cell = cellAt(field, x);

  return [lightChannel(cell, 0), lightChannel(cell, 1), lightChannel(cell, 2)];
}

function assertLevels(
  field: BlockLightField,
  levels: [level: number, x: number, y?: number, z?: number][]
): void {
  for (const [level, ...cell] of levels) {
    assert.equal(lightChannel(cellAt(field, ...cell), 0), level, `cell ${cell}`);
  }
}

describe("BlockLightField", () => {
  it("spreads one level per cell across chunk borders, whatever their size", () => {
    for (const chunkSize of [4, 16]) {
      const { field } = makeLitField({ chunkSize });
      assertLevels(field, [[15, 0], [14, 1], [10, 0, 5], [10, -5], [2, 13], [1, 0, 0, -14], [0, 0, 0, -15]]);
    }
  });

  it("goes around opaque blocks but through slabs and glass", () => {
    const { field, place } = makeLitField();
    place({ x: 2, y: 0, z: 0 }, STONE_ID);
    place({ x: 0, y: 0, z: 2 }, SLAB_ID);
    place({ x: 0, y: 2, z: 0 }, GLASS_ID);
    field.update();
    assert.equal(cellAt(field, 2), LIGHT_OPAQUE);
    assertLevels(field, [[10, 3], [12, 0, 0, 3], [12, 0, 3]]);
  });

  it("tints the light, keeping the brightest channel where two lights meet", () => {
    const { document, field, place } = makeLitField({
      glow: { lightLevel: 12, emissive: "#ff8000" }
    });
    assert.deepEqual([rgbAt(field, 0), rgbAt(field, 3)], [[12, 8, 0], [9, 5, 0]]);
    document.defineMaterialGroup({ id: "blue", lightLevel: 15, emissive: "#0000ff" });
    document.defineBlock(makeBlockDef(5, "cube", { materialGroup: "blue" }));
    place({ x: 6, y: 0, z: 0 }, 5);
    field.update();
    assert.deepEqual(rgbAt(field, 2), [10, 6, 11]);
  });

  it("relights the region around an edit and reports the changed chunks", () => {
    const { field, place, remove } = makeLitField();
    place({ x: 1, y: 0, z: 0 }, STONE_ID);
    assert.ok(field.update().has(lightChunkKey(0, 0, 0)));
    assertLevels(field, [[11, 2]]);
    remove(kOrigin);
    assert.ok(field.update().has(lightChunkKey(-1, 0, 0)));
    assertLevels(field, [[0, -1], [0, 2]]);
    place({ x: 100, y: 0, z: 0 }, STONE_ID);
    assert.equal(field.update().size, 0);
  });

  it("reports every lit chunk once after a repaint, without relighting", () => {
    const { field, changed } = makeLitField();
    field.repaint();
    assert.deepEqual(field.update(), changed);
    assertLevels(field, [[12, 3]]);
    assert.equal(field.update().size, 0);
  });

  it("copies a box across chunk borders cell by cell like rows", () => {
    const { field, place } = makeLitField({ chunkSize: 4 });
    place({ x: 3, y: 1, z: 1 }, STONE_ID);
    field.update();
    const span = 7;
    const box = new Uint16Array(span ** 3);
    field.copyBox(-2, -1, -3, span, box);
    const row = new Uint16Array(span);
    for (let index = 0; index < span ** 2; index++) {
      field.copyRow(-2, (index % span) - 1, Math.floor(index / span) - 3, row);
      assert.deepEqual(box.subarray(index * span, (index + 1) * span), row);
    }
    assert.ok(box.some((cell) => (cell & LIGHT_OPAQUE) !== 0));
  });

  it("notices writes without a command once their chunk turns dirty again", () => {
    const { document: { world }, field } = makeLitField();
    clearAllDirty(world);
    world.silently(() => world.removeVoxel("Ground", { position: kOrigin }));
    field.update();
    assertLevels(field, [[0, 1]]);
  });

  it("lights nothing until a group gains a light level", () => {
    const { document, sources, field, changed } = makeLitField({ glow: { lightLevel: 0 } });
    assert.equal(changed.size, 0);
    document.defineMaterialGroup({ id: "glow", lightLevel: 8 });
    sources.refresh();
    field.invalidate();
    assert.ok(field.update().has(lightChunkKey(0, 0, 0)));
    assertLevels(field, [[7, 1]]);
  });

  it("follows the position, visibility and removal of a light's layer", () => {
    const { document: { world }, field, visibility } = makeLitField({
      layers: ["Ground", "Lamps"]
    });
    world.placeVoxel("Lamps", { position: { x: 0, y: 4, z: 0 }, blockId: GLOW_ID });
    world.placeLayer("Ground", { x: 5, y: 0, z: 0 });
    field.update();
    assertLevels(field, [[15, 5], [13, 7], [11, 0]]);
    visibility.override("Ground", false);
    field.update();
    assertLevels(field, [[6, 5], [10, 1]]);
    world.removeLayer("Lamps");
    field.update();
    assertLevels(field, [[0, 1]]);
  });
});
