// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { VoxelLayer } from "../../../src/document/world/VoxelLayer.ts";
import { OccupancyField } from "../../../src/plugins/engine/OccupancyField.ts";
import { makeVoxelEntry } from "../../helpers/voxelEntry.ts";
import { makeLayer } from "../../helpers/world.ts";

function createLayer(
  cells: [x: number, y: number, z: number][],
  position = { x: 0, y: 0, z: 0 }
): VoxelLayer {
  const layer = makeLayer({ position });
  for (const [x, y, z] of cells) {
    layer.writeVoxelAt({ x, y, z }, makeVoxelEntry());
  }

  return layer;
}

describe("OccupancyField", () => {
  it("projects every layer across chunks, with a one-cell border", () => {
    const field = new OccupancyField().footprint([
      createLayer([[-1, 0, 0], [0, 9, 1]]),
      createLayer([[1, 5, 0]], { x: 1, y: 5, z: 0 })
    ]);
    assert.ok(field);
    const { data, ...bounds } = field;
    assert.partialDeepStrictEqual(bounds, {
      originX: -2,
      originZ: -1,
      width: 5,
      height: 4,
      sizeX: 5,
      sizeZ: 4
    });
    assert.deepEqual([...data], [
      0, 0, 0, 0, 0,
      0, 255, 0, 255, 0,
      0, 0, 255, 0, 0,
      0, 0, 0, 0, 0
    ]);
  });

  it("keeps only the cells of the sliced row", () => {
    const occupancy = new OccupancyField();
    const layers = [createLayer([[0, 0, 0], [2, 2, 0]])];
    assert.equal(occupancy.slice(layers, 0.9)?.data.filter((value) => value > 0).length, 1);
    assert.equal(occupancy.slice(layers, 1), null);
    assert.equal(occupancy.slice(layers, 4), null);
  });

  it("reuses a snapshot until a layer is edited or moved", () => {
    const occupancy = new OccupancyField();
    const layer = createLayer([[0, 0, 0]]);
    const first = occupancy.footprint([layer]);
    assert.equal(occupancy.footprint([layer]), first);
    layer.writeVoxelAt({ x: 1, y: 0, z: 0 }, makeVoxelEntry());
    assert.equal(occupancy.footprint([layer])?.width, 4);
    layer.position.x = 8;
    assert.equal(occupancy.footprint([layer])?.originX, 7);
  });

  it("gives no field without voxels or past the size limit", () => {
    for (const cells of [[], [[0, 0, 0], [4095, 0, 0]]] as [number, number, number][][]) {
      assert.equal(new OccupancyField().footprint([createLayer(cells)]), null);
    }
    assert.equal(new OccupancyField().footprint([]), null);
  });
});
