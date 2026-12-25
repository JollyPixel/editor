// Import Node.js Dependencies
import assert from "node:assert/strict";
import { test } from "node:test";

// Import Third-party Dependencies
import type { Box3 } from "three";

// Import Internal Dependencies
import { revealAnchor } from "../../../src/features/layers/revealAnchor.ts";
import {
  DOOR,
  setupLayers,
  voxelRef
} from "../../helpers/mapLayers.ts";
import { fillLayer } from "../../helpers/voxels.ts";

test("revealAnchor selects and frames the entry a key names, and ignores unknown keys", () => {
  const { world, selection, layers } = setupLayers();
  fillLayer(world, "B", { "2,0,0": 1 });
  const framed: (Box3 | null)[] = [];
  function reveal(
    key: string
  ): void {
    revealAnchor({
      world,
      selection,
      layers,
      frame: (bounds) => framed.push(bounds)
    }, key);
  }

  reveal(`layer:${world.findLayer("B")?.id}`);
  assert.deepEqual(selection.current, voxelRef("B"));

  reveal("object:door");
  assert.deepEqual(selection.current, DOOR);

  for (const key of ["object:gone", "layer:gone", "voxel:door"]) {
    reveal(key);
  }
  assert.deepEqual(selection.current, DOOR);
  assert.deepEqual(framed, [layers.bounds(voxelRef("B")), layers.bounds(DOOR)]);
});
