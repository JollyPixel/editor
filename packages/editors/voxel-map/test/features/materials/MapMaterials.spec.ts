// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Third-party Dependencies
import {
  composeBlockId,
  MaterialGroup
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { MaterialSwatch } from "../../../src/features/materials/MaterialSwatch.ts";
import {
  block,
  DIRT_ID,
  GRASS_ID,
  ROCK_SLOT,
  SAND_ID,
  setupMaterials,
  STONE_ID,
  TERRAIN_SLOT
} from "../../helpers/mapMaterials.ts";

// CONSTANTS
const kMissingId = composeBlockId(9, 1);

function setupGold() {
  const session = setupMaterials(
    [block(GRASS_ID, "terrain/gold"), block(DIRT_ID), block(STONE_ID)],
    [
      new MaterialGroup({
        id: "terrain/gold",
        roughness: 0.4,
        metalness: 1,
        emissive: "#ff0000",
        swatch: "#ffcc00"
      }),
      new MaterialGroup({ id: "terrain/plain" })
    ]
  );
  const [gold, plain] = session.materials.availableTo(GRASS_ID);

  return {
    ...session,
    gold,
    plain,
    finish: () => session.document.materialGroups.get("terrain/gold"),
    groupOf: (blockId: number) => session.document.blocks.get(blockId)?.materialGroup
  };
}

describe("MapMaterials", () => {
  it("lists the materials of a blockset, finished or used, by name", () => {
    const { materials } = setupMaterials(
      [
        block(GRASS_ID, "terrain/wet"),
        block(DIRT_ID, "terrain/wet"),
        block(SAND_ID),
        block(STONE_ID, "rock/wet")
      ],
      [
        new MaterialGroup({ id: "terrain/gold", metalness: 1 }),
        new MaterialGroup({ id: "rock/dull" })
      ]
    );

    const [gold, wet, ...others] = materials.availableTo(SAND_ID);

    assert.deepEqual([gold.name, wet.name, others], ["gold", "wet", []]);
    assert.deepEqual([gold.blockIds, wet.blockIds], [[], [GRASS_ID, DIRT_ID]]);
    assert.equal(gold.finish.metalness, 1);
    assert.ok(wet.finish.equals(new MaterialGroup({ id: "terrain/wet" })));
    assert.equal(materials.findForBlock(GRASS_ID)?.id, "terrain/wet");
    assert.equal(materials.findForBlock(SAND_ID), undefined);
    assert.deepEqual(materials.availableTo(kMissingId), []);
    assert.deepEqual(materials.inSlot(ROCK_SLOT).map(({ id }) => id), ["rock/dull", "rock/wet"]);
  });

  it("assigns a material and drops it again, keeping the finish", () => {
    const { materials, gold, finish, groupOf } = setupGold();

    assert.equal(materials.assign(DIRT_ID, gold.id), true);
    assert.equal(materials.assign(DIRT_ID, gold.id), false);
    assert.equal(groupOf(DIRT_ID), "terrain/gold");

    assert.equal(materials.assign(DIRT_ID, null), true);
    assert.equal(groupOf(DIRT_ID), undefined);
    assert.ok(finish());
  });

  it("refinishes one field and drops an out of range or unchanged value", () => {
    const { materials, gold, finish } = setupGold();

    for (const [patch, accepted] of [
      [{ metalness: 0.5 }, true],
      [{ metalness: 0.5 }, false],
      [{ metalness: 2 }, false],
      [{ normalScale: -1 }, false],
      [{ lightLevel: 12 }, true],
      [{ lightLevel: 16 }, false],
      [{ lightLevel: 2.5 }, false],
      [{ swatch: "#00ff00" }, true],
      [{ swatch: "red" }, false]
    ] as const) {
      assert.equal(materials.refinish(gold, patch), accepted, JSON.stringify(patch));
    }

    const { metalness, roughness, lightLevel, swatch } = finish() ?? {};
    assert.deepEqual(
      [metalness, roughness, lightLevel, swatch],
      [0.5, 0.4, 12, "#00ff00"]
    );
  });

  it("defines the finish of a material only its blocks named", () => {
    const { document, materials } = setupMaterials([block(GRASS_ID, "terrain/wet")]);
    const [wet] = materials.inSlot(TERRAIN_SLOT);

    assert.equal(materials.refinish(wet, { roughness: 0.2 }), true);

    assert.equal(document.materialGroups.get("terrain/wet")?.roughness, 0.2);
  });

  it("resets some finish fields or the whole finish to defaults, keeping the swatch", () => {
    const { materials, gold, plain, finish } = setupGold();
    const { defaults } = MaterialGroup;
    assert.deepEqual(
      [gold.isDefault(["normalScale"]), gold.isDefault(["normalScale", "roughness"])],
      [true, false]
    );
    assert.deepEqual([gold.isDefault(), plain.isDefault()], [false, true]);

    assert.equal(materials.resetFinish(gold, ["roughness", "metalness"]), true);
    assert.equal(finish()?.roughness, defaults.roughness);
    assert.equal(finish()?.metalness, defaults.metalness);
    assert.equal(finish()?.emissive, "#ff0000");

    assert.equal(materials.resetFinish(gold), true);
    assert.equal(materials.resetFinish(gold), false);
    assert.equal(finish()?.emissive, defaults.emissive);
    assert.equal(finish()?.swatch, "#ffcc00");
  });

  it("gives blocks sharing a material one swatch, stored or derived, glowing with its emissive", () => {
    const { materials } = setupMaterials(
      [
        block(GRASS_ID, "terrain/wet"),
        block(DIRT_ID, "terrain/wet"),
        block(SAND_ID, "terrain/lava"),
        block(STONE_ID)
      ],
      [
        new MaterialGroup({ id: "terrain/lava", emissive: "#ff6600", swatch: "#ffcc00" }),
        new MaterialGroup({ id: "terrain/wet", emissiveIntensity: 0, emissive: "#ffffff" })
      ]
    );

    const swatches = materials.swatches();

    assert.equal(swatches.has(STONE_ID), false);
    assert.equal(swatches.get(GRASS_ID), swatches.get(DIRT_ID));
    assert.deepEqual(
      swatches.get(GRASS_ID),
      new MaterialSwatch(MaterialSwatch.derivedColor("terrain/wet"))
    );
    assert.deepEqual(swatches.get(SAND_ID), new MaterialSwatch("#ffcc00", "#ff6600"));
  });
});

describe("MapMaterials lifecycle", () => {
  it("creates a material under a free name with a stored swatch, for a block or none", () => {
    const { document, materials } = setupMaterials([
      block(GRASS_ID, "terrain/Material"),
      block(STONE_ID)
    ]);

    assert.equal(materials.create(TERRAIN_SLOT), "terrain/Material 2");
    assert.equal(
      document.materialGroups.get("terrain/Material 2")?.swatch,
      MaterialSwatch.derivedColor("terrain/Material 2")
    );
    assert.deepEqual(
      materials.inSlot(TERRAIN_SLOT).map(({ blockIds }) => blockIds),
      [[GRASS_ID], []]
    );

    assert.equal(materials.createForBlock(STONE_ID), "rock/Material");
    assert.equal(document.blocks.get(STONE_ID)?.materialGroup, "rock/Material");
    assert.equal(document.materialGroups.has("rock/Material"), true);
    assert.equal(materials.createForBlock(kMissingId), null);
  });

  it("duplicates the current finish under a free copy name with its own swatch and no blocks", () => {
    const { document, materials, gold, groupOf } = setupGold();
    materials.refinish(gold, { roughness: 0.3 });
    assert.equal(materials.duplicate(gold), "terrain/gold copy");

    assert.equal(materials.duplicate(gold), "terrain/gold copy 2");

    const copy = document.materialGroups.get("terrain/gold copy 2");
    assert.deepEqual(
      [copy?.metalness, copy?.roughness, copy?.emissive, copy?.swatch],
      [1, 0.3, "#ff0000", MaterialSwatch.derivedColor("terrain/gold copy 2")]
    );
    assert.equal(groupOf(GRASS_ID), "terrain/gold");
  });

  it("renames a material on every block using it, with its finish and swatch", () => {
    const { document, materials, gold, groupOf } = setupGold();
    materials.assign(DIRT_ID, gold.id);
    materials.createForBlock(STONE_ID);
    const [used] = materials.availableTo(GRASS_ID);

    for (const [name, taken, result] of [
      [" plain ", true, "taken"],
      ["  ", false, "unchanged"],
      ["gold", false, "unchanged"],
      [" Material ", false, "renamed"]
    ] as const) {
      assert.equal(materials.isNameTaken(used, name), taken, name);
      assert.equal(materials.rename(used, name), result, name);
    }

    assert.deepEqual(
      [GRASS_ID, DIRT_ID, STONE_ID].map(groupOf),
      ["terrain/Material", "terrain/Material", "rock/Material"]
    );
    const renamed = document.materialGroups.get("terrain/Material");
    assert.deepEqual([renamed?.roughness, renamed?.swatch], [0.4, "#ffcc00"]);
    assert.equal(document.materialGroups.has("terrain/gold"), false);
  });

  it("removes a material from every block and drops its finish", () => {
    const { materials, gold, finish, groupOf } = setupGold();
    materials.assign(DIRT_ID, gold.id);

    materials.remove(materials.availableTo(GRASS_ID)[0]);

    assert.deepEqual([GRASS_ID, DIRT_ID].map(groupOf), [undefined, undefined]);
    assert.equal(finish(), undefined);
    assert.deepEqual(materials.availableTo(GRASS_ID).map(({ name }) => name), ["plain"]);
  });
});

it("MapMaterial.useOn toggles on an editable block of its blockset and explains the rest", () => {
  const { document, gold } = setupGold();

  for (const [blockId, editable, expected] of [
    [DIRT_ID, true, "apply"],
    [GRASS_ID, true, "unapply"],
    [kMissingId, true, "Select a block to apply this material"],
    [STONE_ID, true, `block-${STONE_ID} belongs to another blockset`],
    [DIRT_ID, false, "You can only view the blocks of this blockset"]
  ] as const) {
    const use = gold.useOn(document.blocks.get(blockId), () => editable);

    assert.equal(use.kind === "blocked" ? use.reason : use.kind, expected);
  }
});
