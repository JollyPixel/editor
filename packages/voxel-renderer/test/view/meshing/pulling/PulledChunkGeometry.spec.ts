// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  FaceDirectionRanges,
  FaceRangeRecords,
  PulledChunkGeometry,
  PulledChunkMesh
} from "../../../../src/view/meshing/index.ts";
import {
  buildChunk,
  firstGeometry,
  makeMeshFixture,
  place
} from "../../../helpers/meshFixture.ts";
import { RAMP_ID, STAIR_ID } from "../../../helpers/ids.ts";
import { expandPulled } from "../../../helpers/pulledFaces.ts";

// CONSTANTS
const kEpsilon = 1e-6;

function makeMixedFixture(
  ambientOcclusion = false
) {
  const fixture = makeMeshFixture({ chunkSize: 8, ambientOcclusion });
  place(fixture, [1, 0, 1]);
  place(fixture, [2, 0, 1], RAMP_ID);
  place(fixture, [3, 0, 1], RAMP_ID, 1);
  place(fixture, [1, 0, 2], STAIR_ID, 2);
  place(fixture, [2, 0, 2], STAIR_ID, 5);
  place(fixture, [2, 1, 2]);
  place(fixture, [5, 3, 6], RAMP_ID, 3);
  place(fixture, [6, 3, 6]);
  place(fixture, [7, 7, 7], STAIR_ID, 7);

  return fixture;
}

function makeCube(): PulledChunkGeometry {
  const fixture = makeMeshFixture();
  place(fixture, [0, 0, 0]);

  return firstGeometry(fixture);
}

function assertClose(
  actual: ArrayLike<number>,
  expected: ArrayLike<number>
): void {
  assert.equal(actual.length, expected.length);
  for (let index = 0; index < expected.length; index++) {
    assert.ok(Math.abs(actual[index] - expected[index]) < kEpsilon, `component ${index}`);
  }
}

describe("PulledChunkGeometry", () => {
  it("expands to the vertices its face records describe", () => {
    for (const ambientOcclusion of [false, true]) {
      const fixture = makeMixedFixture(ambientOcclusion);
      const geometry = firstGeometry(fixture);
      const expected = expandPulled(geometry);
      const actual = geometry.toIndexedGeometry();
      assert.equal(geometry.faceCount, fixture.builder.stats.faces);
      assertClose(actual.getAttribute("position").array, expected.getAttribute("position").array);
      assert.deepEqual([...actual.getIndex()?.array ?? []], [...expected.getIndex()?.array ?? []]);
    }
  });

  it("draws one instance of an indexed four-corner quad per face", () => {
    const geometry = firstGeometry(makeMixedFixture());
    const corners = geometry.getAttribute("position");
    assert.equal(geometry.instanceCount, geometry.faceCount);
    assert.equal(corners.count, 4);
    assert.deepEqual(
      Array.from(geometry.getIndex()?.array ?? [], (index) => corners.getX(index)),
      [0, 1, 2, 0, 2, 3]
    );
  });

  it("spreads faces evenly over the rows of an RG32UI texture 2048 texels wide at most", () => {
    for (const [layers, extra, width, height] of [[3, 0, 1536, 3], [2, 1, 1539, 2]]) {
      const fixture = makeMeshFixture({ chunkSize: 32 });
      for (let index = 0; index < 256 * layers; index++) {
        place(fixture, [(index % 16) * 2, Math.floor(index / 256) * 2, ((index >> 4) % 16) * 2]);
      }
      if (extra > 0) {
        place(fixture, [31, 4, 31]);
      }
      const { faces, faceCount } = firstGeometry(fixture);
      assert.equal(faceCount, ((256 * layers) + extra) * 6);
      assert.deepEqual([faces.image.width, faces.image.height], [width, height]);
      assert.equal(faces.image.data?.length, width * height * 2);
      assert.equal(faces.format, THREE.RGIntegerFormat);
      assert.equal(faces.type, THREE.UnsignedIntType);
    }
    assert.equal(makeCube().faces.image.width, 6);
  });

  it("bounds the cells its faces occupy, also when recomputed", () => {
    const fixture = makeMeshFixture({ chunkSize: 8 });
    place(fixture, [1, 2, 3]);
    place(fixture, [4, 5, 6]);
    const geometry = firstGeometry(fixture);
    for (let pass = 0; pass < 2; pass++) {
      assert.deepEqual(geometry.boundingBox?.min.toArray(), [1, 2, 3]);
      assert.deepEqual(geometry.boundingBox?.max.toArray(), [5, 6, 7]);
      assert.deepEqual(geometry.boundingSphere?.center.toArray(), [3, 4, 5]);
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
    }
  });

  it("disposes its face texture but not the corner attributes it shares", () => {
    const [first, second] = [makeCube(), makeCube()];
    const released: unknown[] = [];
    first.faces.addEventListener("dispose", () => released.push("faces"));
    first.addEventListener("dispose", () => {
      released.push(...Object.values(first.attributes), first.index);
    });
    assert.equal(first.getAttribute("position"), second.getAttribute("position"));
    assert.equal(first.getIndex(), second.getIndex());
    first.dispose();
    assert.deepEqual(released, ["faces", null]);
    assert.equal(second.getAttribute("position").count, 4);
  });

  it("rejects a word array that does not fill the texture", () => {
    assert.throws(() => new PulledChunkGeometry({
      words: new Uint32Array(3),
      ranges: FaceDirectionRanges.fromCounts([2, 0, 0, 0, 0, 0, 0]),
      templates: makeMeshFixture().builder.faceTemplates,
      records: new FaceRangeRecords(),
      bounds: new THREE.Box3()
    }), /expected 4 words/);
  });
});

describe("FaceDirectionRanges", () => {
  it("rejects counts or boundaries that describe no ranges", () => {
    assert.throws(() => FaceDirectionRanges.fromCounts([1]), /expected 7 counts/);
    for (const boundaries of [[0], [1, 1, 1, 1, 1, 1, 1, 1], [0, 2, 1, 2, 2, 2, 2, 2]]) {
      assert.throws(() => new FaceDirectionRanges(boundaries), RangeError);
    }
  });
});

describe("PulledChunkMesh raycast", () => {
  const geometries = [...buildChunk(makeMixedFixture()).values()];

  function cast(
    origin: [number, number, number],
    direction: [number, number, number],
    options: { expanded?: boolean; side?: THREE.Side; near?: number; far?: number; } = {}
  ): THREE.Intersection[] {
    const { expanded = false, side = THREE.FrontSide, near, far } = options;
    const material = new THREE.MeshBasicMaterial({ side });
    const meshes = geometries.map((geometry) => {
      const mesh = expanded ?
        new THREE.Mesh(expandPulled(geometry), material) :
        new PulledChunkMesh(geometry, material);
      mesh.position.set(10, -2, 4);
      mesh.updateMatrixWorld(true);

      return mesh;
    });

    return new THREE.Raycaster(
      new THREE.Vector3(...origin),
      new THREE.Vector3(...direction).normalize(),
      near,
      far
    ).intersectObjects(meshes, false);
  }

  it("hits what the expanded mesh hits, on every material side", () => {
    const rays: Parameters<typeof cast>[] = [
      [[11.5, 10, 5.5], [0, -1, 0]],
      [[12.25, 10, 5.5], [0, -1, 0]],
      [[0, -1.5, 5.25], [1, 0, 0]],
      [[15.5, 10, 10.5], [0.1, -1, 0.05]],
      [[11.5, 10, 5.5], [0, -1, 0], { side: THREE.BackSide }],
      [[0, -1.5, 5.25], [1, 0, 0], { side: THREE.DoubleSide }],
      [[11.5, 10, 5.5], [0, -1, 0], { side: THREE.DoubleSide, near: 11.5 }]
    ];
    for (const [origin, direction, options] of rays) {
      const expected = cast(origin, direction, { ...options, expanded: true });
      const actual = cast(origin, direction, options);
      assert.ok(expected.length > 0);
      assert.equal(actual.length, expected.length, `ray from ${origin}`);
      for (const [index, hit] of expected.entries()) {
        const { point, normal, distance, faceIndex, face } = actual[index];
        assert.ok(normal && hit.normal);
        assertClose(
          [distance, ...point.toArray(), ...normal.toArray()],
          [hit.distance, ...hit.point.toArray(), ...hit.normal.toArray()]
        );
        assert.equal(faceIndex, hit.faceIndex);
        assert.equal(face?.a, hit.face?.a);
      }
    }
  });

  it("misses outside the bounding volume or the ray's range", () => {
    assert.deepEqual(cast([-50, 50, -50], [0, 1, 0]), []);
    assert.deepEqual(cast([11.5, 10, 5.5], [0, -1, 0], { far: 5 }), []);
    assert.deepEqual(cast([11.5, 10, 5.5], [0, -1, 0], { near: 100 }), []);
  });
});
