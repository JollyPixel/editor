// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import { VoxelTemplate } from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { CellRegion } from "../../../../src/features/placement/CellRegion.ts";
import { CopySource } from "../../../../src/features/placement/CopySource.ts";
import { Placement } from "../../../../src/features/placement/Placement.ts";
import {
  LayerSource,
  TemplateSource,
  type PlacementSource
} from "../../../../src/features/placement/PlacementSource.ts";
import { RegionSource } from "../../../../src/features/placement/RegionSource.ts";
import { CopyPresence } from "../../../../src/features/placement/collaboration/CopyPresence.ts";
import { PlacementPresence } from "../../../../src/features/placement/collaboration/PlacementPresence.ts";
import { RegionPresence } from "../../../../src/features/placement/collaboration/RegionPresence.ts";
import {
  cell,
  createWorld
} from "../../../helpers/voxels.ts";

// CONSTANTS
const kWorld = createWorld({
  Draft: {
    "0,0,0": 1,
    "1,0,0": 1,
    "2,0,0": 1
  }
});
const kWall = new VoxelTemplate({
  id: "wall",
  name: "Wall",
  pivot: cell(1, 0, 0),
  positions: [0, 0, 0, 1, 0, 0, 1, 1, 0],
  voxels: [256, 512, 256],
  partners: [-1, 768, -1]
});

function overTheWire<TPresence>(
  presence: object
): TPresence {
  return JSON.parse(JSON.stringify(presence));
}

function captureRow(
  to: number,
  from = 0
): RegionSource {
  const source = RegionSource.capture(
    kWorld,
    "Draft",
    CellRegion.spanning(cell(from, 0, 0), cell(to, 0, 0))
  );
  assert.ok(source);

  return source;
}

function present(
  source: PlacementSource,
  transform = {}
): PlacementPresence {
  return PlacementPresence.fromPlacement(
    Placement.at(source, cell(4, 0, -1)).turnedBy(transform)
  );
}

describe("PlacementPresence", () => {
  test("carries each source by reference over the wire, with its cell and transform", () => {
    const copy = CopySource.fromSnapshot(kWall);
    const layer = LayerSource.capture(kWorld, "Draft");
    assert.ok(layer);
    const cases: [PlacementSource, object][] = [
      [new TemplateSource("wall"), { kind: "template", templateId: "wall" }],
      [layer, { kind: "layer", layerName: "Draft" }],
      [copy, { kind: "copy", copyId: copy.id }],
      [
        captureRow(1),
        {
          kind: "region",
          layerName: "Draft",
          region: { min: cell(0, 0, 0), max: cell(2, 1, 1) }
        }
      ]
    ];

    for (const [source, ref] of cases) {
      const presence = present(source, { rotation: 1, flipX: true });
      const received = PlacementPresence.parse(overTheWire(presence));

      assert.deepEqual(received?.source, ref);
      assert.deepEqual(received?.position, cell(4, 0, -1));
      assert.equal(received?.transform, presence.transform);
      assert.ok(presence.equals(received));
    }
  });

  test("compares sources by reference id, then cell and transform", () => {
    const wall = present(new TemplateSource("wall"));

    assert.ok(wall.equals(present(new TemplateSource("wall"))));
    assert.ok(!wall.equals(present(new TemplateSource("wall"), { rotation: 1 })));
    assert.ok(!wall.equals(present(new TemplateSource("door"))));
    assert.ok(!wall.equals(present(captureRow(1))));
    assert.ok(!wall.equals(null));
    assert.ok(present(captureRow(1)).equals(present(captureRow(1))));
    assert.ok(!present(captureRow(1)).equals(present(captureRow(2))));
  });

  test("rejects malformed payloads", () => {
    const valid = overTheWire<Record<string, unknown>>(present(new TemplateSource("wall")));

    assert.notEqual(PlacementPresence.parse(valid), null);
    for (const payload of [
      null,
      "wall",
      { ...valid, source: { kind: "brush", templateId: "wall" } },
      { ...valid, source: { kind: "template", templateId: "" } },
      { ...valid, source: { kind: "layer", templateId: "wall" } },
      { ...valid, source: { kind: "region", layerName: "Draft" } },
      {
        ...valid,
        source: {
          kind: "region",
          layerName: "Draft",
          region: { min: cell(0, 0, 0), max: cell(2, 0, 1) }
        }
      },
      { ...valid, source: { kind: "copy", copyId: "" } },
      { ...valid, position: { x: 0.5, y: 0, z: 0 } },
      { ...valid, position: { x: 0, y: 0 } },
      { ...valid, transform: 32 },
      { ...valid, transform: -1 },
      { ...valid, transform: "0" }
    ]) {
      assert.equal(PlacementPresence.parse(payload), null, JSON.stringify(payload));
    }
  });
});

describe("RegionPresence", () => {
  test("rejects malformed voxel payloads", () => {
    const valid = {
      ...overTheWire<ReturnType<RegionPresence["toJSON"]>>(new RegionPresence(captureRow(1)))
    };

    assert.notEqual(RegionPresence.parse(valid), null);
    for (const payload of [
      null,
      { ...valid, layerName: "" },
      { ...valid, region: { min: valid.region.min, max: valid.region.min } },
      { ...valid, origin: { x: 0.5, y: 0, z: 0 } },
      { ...valid, pivot: { x: 0.5, y: 0, z: 0 } },
      { ...valid, positions: [0, 0, 0] },
      { ...valid, positions: [0, 0, -1, 1, 0, 0] },
      { ...valid, voxels: [256, -1] },
      { ...valid, voxels: [], positions: [], partners: [] },
      { ...valid, partners: [-1] },
      { ...valid, partners: [-2, -1] }
    ]) {
      assert.equal(RegionPresence.parse(payload), null, JSON.stringify(payload));
    }
  });

  test("compares the region and the voxels it carries", () => {
    const presence = new RegionPresence(captureRow(1));

    assert.ok(presence.equals(RegionPresence.parse(overTheWire(presence))));
    assert.ok(!presence.equals(new RegionPresence(captureRow(2, 1))));
    assert.ok(!presence.equals(null));
  });
});

describe("CopyPresence", () => {
  test("carries the copied voxels and their pivot over the wire", () => {
    const presence = new CopyPresence(CopySource.fromSnapshot(kWall));
    const { source } = presence;

    const received = CopyPresence.parse(overTheWire(presence));
    assert.ok(received);

    assert.equal(received.source.id, source.id);
    assert.deepEqual(received.source.snapshot.pivot, kWall.pivot);
    assert.deepEqual(
      [...received.source.snapshot.localVoxels()],
      [...kWall.localVoxels()]
    );
    assert.ok(received.equals(presence));
    assert.ok(received.describes(source.toRef()));
  });

  test("rejects a payload without a copy id or voxels", () => {
    const valid = overTheWire<object>(new CopyPresence(CopySource.fromSnapshot(kWall)));

    for (const payload of [
      null,
      { ...valid, copyId: "" },
      { ...valid, voxels: [], positions: [], partners: [] }
    ]) {
      assert.equal(CopyPresence.parse(payload), null, JSON.stringify(payload));
    }
  });
});
