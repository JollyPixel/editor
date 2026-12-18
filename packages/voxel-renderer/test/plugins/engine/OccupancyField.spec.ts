// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { VoxelLayer } from "../../../src/document/world/VoxelLayer.ts";
import { OccupancyField } from "../../../src/plugins/engine/OccupancyField.ts";
import { makeVoxelEntry } from "../../helpers/voxelEntry.ts";

function createLayer(
  cells: readonly [number, number, number][],
  position = { x: 0, y: 0, z: 0 }
): VoxelLayer {
  const layer = new VoxelLayer({
    id: "banks",
    name: "Banks",
    order: 0,
    chunkSize: 4,
    position
  });
  for (const [x, y, z] of cells) {
    layer.writeVoxelAt({ x, y, z }, makeVoxelEntry(1));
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
    assert.deepEqual([field.originX, field.originZ], [-2, -1]);
    assert.deepEqual([field.width, field.height], [5, 4]);
    assert.deepEqual([field.sizeX, field.sizeZ], [5, 4]);
    assert.deepEqual([...field.data], [
      0, 0, 0, 0, 0,
      0, 255, 0, 255, 0,
      0, 0, 255, 0, 0,
      0, 0, 0, 0, 0
    ]);
  });

  it("keeps only the cells of the sliced row", () => {
    const occupancy = new OccupancyField();
    const layers = [createLayer([[0, 0, 0], [2, 2, 0]])];

    assert.deepEqual(
      occupancy.slice(layers, 0.9)?.data.filter((value) => value > 0).length,
      1
    );
    assert.strictEqual(occupancy.slice(layers, 1), null);
    assert.strictEqual(occupancy.slice(layers, 4), null);
  });

  it("reuses a snapshot until a layer is edited or moved", () => {
    const occupancy = new OccupancyField();
    const layer = createLayer([[0, 0, 0]]);
    const first = occupancy.footprint([layer]);
    assert.strictEqual(occupancy.footprint([layer]), first);

    layer.writeVoxelAt({ x: 1, y: 0, z: 0 }, makeVoxelEntry(1));
    const edited = occupancy.footprint([layer]);
    assert.notStrictEqual(edited, first);

    layer.position.x = 8;
    assert.strictEqual(occupancy.footprint([layer])?.originX, 7);
    assert.strictEqual(occupancy.footprint([]), null);
  });

  it("gives no field past the size limit", () => {
    assert.strictEqual(
      new OccupancyField().footprint([createLayer([[0, 0, 0], [4095, 0, 0]])]),
      null
    );
  });
});
