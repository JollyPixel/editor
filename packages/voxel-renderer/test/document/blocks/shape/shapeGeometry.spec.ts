// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  type BlockShape,
  BlockShapeRegistry,
  buildShapeGeometry,
  type ShapeGeometry
} from "../../../../src/document/blocks/shape/index.ts";
import {
  Cube,
  Ramp,
  Stair
} from "../../../../src/document/blocks/shape/library/index.ts";
import { FACE } from "../../../../src/document/geometry/faceDirection.ts";
import { VoxelTransform } from "../../../../src/document/geometry/VoxelTransform.ts";
import { rotateVertex } from "../../../../src/document/geometry/rotation.ts";

function faceRange(
  geometry: ShapeGeometry,
  face: FACE
) {
  return geometry.ranges.find(
    (range) => range.face === face
  );
}

function findSlot(
  geometry: ShapeGeometry,
  slot: string
) {
  return geometry.ranges.find(
    (range) => range.slot === slot
  );
}

describe("buildShapeGeometry", () => {
  it("emits four vertices and two triangles per cube face", () => {
    const geometry = buildShapeGeometry(new Cube());

    assert.equal(geometry.positions.length, 24 * 3);
    assert.equal(geometry.uvs.length, 24 * 2);
    assert.equal(geometry.indices.length, 6 * 6);
    assert.equal(geometry.ranges.length, 6);
    for (const range of geometry.ranges) {
      assert.equal(range.count, 4);
    }
  });

  it("packs ranges back to back over every vertex", () => {
    const geometry = buildShapeGeometry(new Stair());

    let expected = 0;
    for (const range of geometry.ranges) {
      assert.equal(range.start, expected);
      expected += range.count;
    }
    assert.equal(expected, geometry.positions.length / 3);
  });

  it("exposes the polygons a slot was built from", () => {
    const shape = new Stair();
    const geometry = buildShapeGeometry(shape);
    const range = findSlot(geometry, "right");
    assert.ok(range);

    assert.equal(range.definitions.length, 2);
    assert.deepEqual(
      range.definitions,
      shape.faces.filter((face) => face.face === FACE.PosX)
    );
  });

  it("triangulates a three vertex face into a single triangle", () => {
    const geometry = buildShapeGeometry(new Ramp());
    const range = faceRange(geometry, FACE.NegX);

    assert.equal(range?.count, 3);
    assert.deepEqual(
      [...geometry.indices.slice(0, 3)],
      [0, 1, 2]
    );
  });

  it("keeps uvs in normalized tile space", () => {
    const geometry = buildShapeGeometry(new Stair());

    for (const value of geometry.uvs) {
      assert.ok(value >= 0 && value <= 1, `uv ${value} out of range`);
    }
  });

  it("copies the face normal onto every vertex of that polygon", () => {
    const geometry = buildShapeGeometry(new Cube());
    const range = faceRange(geometry, FACE.PosX);
    assert.ok(range);

    for (let index = range.start; index < range.start + range.count; index++) {
      assert.deepEqual(
        [...geometry.normals.slice(index * 3, (index * 3) + 3)],
        [1, 0, 0]
      );
    }
  });

  it("returns empty buffers for a shape without faces", () => {
    const shape: BlockShape = {
      id: "empty",
      collisionHint: "none",
      faces: [],
      occludes: () => false
    };
    const geometry = buildShapeGeometry(shape);

    assert.equal(geometry.positions.length, 0);
    assert.equal(geometry.indices.length, 0);
    assert.deepEqual(geometry.ranges, []);
  });

  it("covers every default shape without dropping a face definition", () => {
    for (const shape of BlockShapeRegistry.createDefault()) {
      const geometry = buildShapeGeometry(shape);
      const vertices = shape.faces.reduce(
        (total, face) => total + face.vertices.length,
        0
      );

      assert.equal(
        geometry.positions.length / 3,
        vertices,
        `${shape.id} lost vertices`
      );
      assert.equal(
        geometry.ranges.reduce((total, range) => total + range.count, 0),
        vertices,
        `${shape.id} ranges do not cover every vertex`
      );
    }
  });

  it("places vertices where the chunk mesher rotates them", () => {
    const shape = new Ramp();
    const identity = buildShapeGeometry(shape);

    for (const transform of orientations()) {
      const geometry = buildShapeGeometry(shape, transform);
      const expected = new Set(vertexKeys(identity.positions, transform));

      assert.deepEqual(
        new Set(vertexKeys(geometry.positions)),
        expected,
        `transform ${transform.packed}`
      );
    }
  });

  it("keeps every triangle facing its normal once rotated or flipped", () => {
    for (const shape of [new Cube(), new Ramp(), new Stair()]) {
      for (const transform of orientations()) {
        const geometry = buildShapeGeometry(shape, transform);

        for (let index = 0; index < geometry.indices.length; index += 3) {
          const facing = readFacing(geometry, index);

          assert.ok(
            facing > 0,
            `${shape.id} transform ${transform.packed} triangle ${index / 3}`
          );
        }
      }
    }
  });
});

function orientations(): VoxelTransform[] {
  return [0, 1, 2, 3].flatMap((rotation) => [false, true].map(
    (flipY) => new VoxelTransform({
      rotation,
      flipY
    })
  ));
}

function vertexKeys(
  positions: Float32Array,
  transform: VoxelTransform = VoxelTransform.Identity
): string[] {
  const keys: string[] = [];
  for (let index = 0; index < positions.length; index += 3) {
    const vertex = rotateVertex(
      [positions[index], positions[index + 1], positions[index + 2]],
      transform
    );
    keys.push(vertex.map((value) => value.toFixed(4)).join(","));
  }

  return keys;
}

function readFacing(
  geometry: ShapeGeometry,
  index: number
): number {
  const { positions, normals, indices } = geometry;
  const [a, b, c] = [0, 1, 2].map((offset) => {
    const vertex = indices[index + offset] * 3;

    return [
      positions[vertex],
      positions[vertex + 1],
      positions[vertex + 2]
    ];
  });
  const ab = a.map((value, axis) => b[axis] - value);
  const ac = a.map((value, axis) => c[axis] - value);
  const cross = [
    (ab[1] * ac[2]) - (ab[2] * ac[1]),
    (ab[2] * ac[0]) - (ab[0] * ac[2]),
    (ab[0] * ac[1]) - (ab[1] * ac[0])
  ];
  const normal = indices[index] * 3;

  return (cross[0] * normals[normal]) +
    (cross[1] * normals[normal + 1]) +
    (cross[2] * normals[normal + 2]);
}
