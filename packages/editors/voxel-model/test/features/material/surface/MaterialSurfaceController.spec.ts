// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { MaterialSurface } from "@jolly-pixel/asset.voxel-model/client";
import { PeerMarks } from "@jolly-pixel/ui";

// Import Internal Dependencies
import {
  SURFACE_GROUPS,
  sliderMax
} from "#src/features/material/surface/surfaceFields.ts";
import {
  GLASS_SURFACE,
  createMaterialHarness
} from "../materialHarness.ts";
import { BOB } from "../../../fixtures/peers.ts";

// CONSTANTS
const kMetal = MaterialSurface.create({ metalness: 0.8 });

function editGlass() {
  const harness = createMaterialHarness();
  const block = harness.addBlock({ materialId: harness.glass });
  harness.controller.select(harness.glass);
  harness.actions.length = 0;

  return {
    ...harness,
    block,
    layer: () => harness.previews.layer(harness.glass, null)
  };
}

describe("MaterialSurfaceController", () => {
  test("previews on every block of the material and writes one command on commit", () => {
    const { surface, block, addBlock, stored, actions, glass } = editGlass();
    const leg = addBlock({ materialId: glass });
    const plain = addBlock();
    actions.length = 0;

    surface.preview(kMetal);
    assert.deepEqual([block.surface, leg.surface, plain.surface], [kMetal, kMetal, null]);
    assert.deepEqual([stored(glass), actions], [GLASS_SURFACE, []]);

    surface.commit(kMetal);
    assert.deepEqual([stored(glass), actions], [kMetal, ["material-changed"]]);
  });

  test("gathers previewed fields in this person's layer and ends it after writing them", () => {
    const { document, surface, layer } = editGlass();
    const layerAtCommand: unknown[] = [];
    document.on("change", () => layerAtCommand.push(layer()));

    surface.preview({ metalness: 0.5 });
    surface.preview({ roughness: 0.2 });
    assert.deepEqual(layer(), { metalness: 0.5, roughness: 0.2 });
    surface.commit({ roughness: 0.2 });

    assert.deepEqual(layerAtCommand, [{ metalness: 0.5, roughness: 0.2 }]);
    assert.equal(layer(), undefined);
  });

  test("keeps the fields others store or drag, under the ones this person previews", () => {
    const { document, surface, previews, stored, glass } = editGlass();
    const expected = { ...GLASS_SURFACE, roughness: 0.2, metalness: 0.8 };
    surface.preview({ metalness: 0.8 });

    previews.set(glass, "bob", { roughness: 0.3, metalness: 0.1 });
    assert.deepEqual(surface.edited?.surface, { ...expected, roughness: 0.3 });
    previews.end(glass, "bob");
    document.changeMaterial(glass, { roughness: 0.2 });
    assert.deepEqual(surface.edited?.surface, expected);
    surface.commit({ metalness: 0.8 });
    assert.deepEqual(stored(glass), expected);
  });

  test("shows the stored surface again when the commit matches it or the row is let go", () => {
    const { controller, surface, block, actions } = editGlass();

    surface.preview(kMetal);
    surface.commit(GLASS_SURFACE);
    assert.deepEqual(block.surface, GLASS_SURFACE);
    surface.preview(kMetal);
    controller.select(null);
    surface.preview(kMetal);
    surface.commit(kMetal);

    assert.deepEqual([block.surface, surface.edited, actions], [GLASS_SURFACE, null, []]);
  });

  test("names the peers editing the same material, and whether the viewport shades with light", () => {
    const { surface, presence, view, glass } = editGlass();
    presence.materialEdits = new PeerMarks([[BOB, glass]]);
    assert.deepEqual([surface.editors, surface.lit], [[BOB], true]);

    view.update({ lighting: "flat" });
    assert.equal(surface.lit, false);
  });
});

test("sliderMax ends a slider at the schema maximum, or at the field's own for an unbounded value", () => {
  const ends = SURFACE_GROUPS
    .flatMap((group) => group.fields)
    .flatMap((field) => (field.control === "slider" ? [[field.key, sliderMax(field)]] : []));

  assert.deepEqual(ends, [
    ["opacity", 1],
    ["roughness", 1],
    ["metalness", 1],
    ["emissiveIntensity", 5]
  ]);
});
