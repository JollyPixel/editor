// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  boundingRect,
  geometryMirrored,
  geometryRotation,
  rotateUv
} from "#src/uv/geometry/geometry.ts";
import {
  UVRegion,
  type UVGeometry
} from "#src/uv/region/UVRegion.ts";
import {
  spreadRegion,
  stackedRegion
} from "../../helpers/uv/region.ts";

// CONSTANTS
const kWide = { x: 0, y: 0, width: 16, height: 8 };
const kSquare = { x: 16, y: 0, width: 8, height: 8 };
const kIdentity = { id: "r1", color: "#f00" };

describe("UVRegion.rotated", () => {
  test("a stacked region turns its shared rect, kept by serialization, free and unfold", () => {
    const rotated = stackedRegion(kWide).rotated("ccw");
    assert.deepEqual(rotated.toJSON(), {
      ...kIdentity,
      state: "stacked",
      rect: { x: 0, y: 0, width: 8, height: 16, rotation: 3 }
    });
    assert.deepEqual(new UVRegion(rotated.toJSON()).toJSON(), rotated.toJSON());
    for (const region of [rotated, rotated.free(), rotated.unfold()]) {
      for (const slot of region.activeSlots) {
        const { width, rotation } = region.slotGeometry(slot) as typeof kWide & { rotation: number; };
        assert.deepEqual([width, rotation], [8, 3], `${region.state} ${slot}`);
      }
    }
  });

  test("an unfolded net turns as one piece around its bounds", () => {
    const net = spreadRegion("unfolded", { front: kWide, top: kSquare });
    const rotated = net.rotated("cw");
    assert.deepEqual(rotated.slotGeometry("front"), { x: 0, y: 0, width: 8, height: 16, rotation: 1 });
    assert.deepEqual(rotated.slotGeometry("top"), { x: 0, y: 16, width: 8, height: 8, rotation: 1 });
    assert.deepEqual(rotated.rotated("ccw").toJSON(), net.toJSON());
    assert.deepEqual(rotated.rotated("cw").rotated("cw").rotated("cw")
      .toJSON(), net.toJSON());
  });

  test("a free region turns only the given slot, a later move keeping its orientation", () => {
    const region = spreadRegion("free", { front: { ...kWide, mirrored: true }, top: kSquare });
    const turned = region.rotated("cw", "front").movedTo({ x: 10, y: 10 }, "front");
    assert.deepEqual(
      turned.slotGeometry("front"),
      { x: 10, y: 10, width: 8, height: 16, rotation: 1, mirrored: true }
    );
    assert.deepEqual(turned.slotGeometry("top"), kSquare);
    assert.equal(region.rotated("cw"), region);
    assert.equal(region.rotated("cw", "unknown"), region);
  });

  test("withGeometry replaces one free slot and ignores other states", () => {
    const region = spreadRegion("free", { front: kWide });
    const net = spreadRegion("unfolded", { front: kWide });
    const geometry: UVGeometry = { x: 0, y: 0, width: 8, height: 4, rotation: 1 };

    assert.deepEqual(region.withGeometry("front", geometry).slotGeometry("front"), geometry);
    assert.equal(region.withGeometry("top", geometry), region);
    assert.equal(net.withGeometry("front", geometry), net);
  });
});

describe("UVRegion.stack rotation", () => {
  const turned = { x: 0, y: 0, width: 8, height: 8, rotation: 1 } as const;

  test("adopts the most common rotation among the active slots", () => {
    const region = spreadRegion("free", { front: turned, back: { ...turned, x: 8 }, top: kSquare }).stack();
    assert.equal(region.slotGeometry("top").rotation, 1);
    assert.equal(region.free().slotGeometry("top").rotation, 1);
  });

  test("a tie keeps the rotation of the slot stacked on", () => {
    const region = spreadRegion("free", { front: turned, top: kSquare });
    assert.equal(region.stack("top").slotGeometry("front").rotation, undefined);
    assert.equal(region.stack("front").slotGeometry("top").rotation, 1);
  });

  test("an outvoted target turns back to the dominant rotation", () => {
    const region = spreadRegion("free", {
      front: { ...turned, height: 16 },
      back: { ...kWide, x: 8 },
      top: { ...kWide, x: 24 }
    }).stack("front");
    assert.deepEqual(region.slotGeometry("front"), kWide);
    assert.deepEqual(region.free().slotGeometry("front"), kWide);
  });
});

describe("UVRegion.mirrored", () => {
  function shownCorners(
    region: UVRegion
  ): [number, number][] {
    const geometry = region.slotGeometry("front");

    return [[0, 0], [1, 0], [0, 1]].map(([u, v]) => rotateUv(
      geometryMirrored(geometry) ? 1 - u : u,
      v,
      geometryRotation(geometry)
    ));
  }

  test("flips what every orientation shows across the canvas", () => {
    for (const rotation of [0, 1, 2, 3] as const) {
      for (const mirrored of [false, true]) {
        const region = stackedRegion({ ...kSquare, rotation, mirrored });
        const before = shownCorners(region);
        const name = `rotation ${rotation}, mirrored ${mirrored}`;
        const flips = {
          horizontal: before.map(([u, v]) => [1 - u, v]),
          vertical: before.map(([u, v]) => [u, 1 - v])
        };
        assert.deepEqual(shownCorners(region.mirrored("horizontal")), flips.horizontal, name);
        assert.deepEqual(shownCorners(region.mirrored("vertical")), flips.vertical, name);
      }
    }
  });

  test("a stacked mirror reaches every slot and survives serialization and resize", () => {
    const region = stackedRegion(kSquare).mirrored("horizontal");
    assert.deepEqual(region.toJSON(), {
      ...kIdentity,
      state: "stacked",
      rect: { ...kSquare, mirrored: true }
    });
    const free = region.free();
    assert.ok(free.activeSlots.every((slot) => geometryMirrored(free.slotGeometry(slot))));
    assert.deepEqual(
      region.resized({ x: 0, y: 0, width: 4, height: 4 }).slotGeometry("front"),
      { x: 0, y: 0, width: 4, height: 4, mirrored: true }
    );
  });

  test("an unfolded net mirrors as one piece, a free region only the given slot", () => {
    const net = spreadRegion("unfolded", { front: kWide, top: kSquare });
    const mirrored = net.mirrored("horizontal");
    assert.deepEqual(mirrored.slotGeometry("front"), { ...kWide, x: 8, mirrored: true });
    assert.deepEqual(mirrored.slotGeometry("top"), { ...kSquare, x: 0, mirrored: true });
    assert.deepEqual(mirrored.mirrored("horizontal").toJSON(), net.toJSON());
    const column = spreadRegion("unfolded", { front: kWide, top: { ...kSquare, x: 0, y: 8 } })
      .mirrored("vertical");
    assert.deepEqual(boundingRect(column.slotGeometry("front")), { ...kWide, y: 8 });
    assert.deepEqual(boundingRect(column.slotGeometry("top")), { ...kSquare, x: 0, y: 0 });

    const free = spreadRegion("free", { front: kWide, top: kSquare });
    assert.equal(free.mirrored("horizontal"), free);
    const flipped = free.mirrored("vertical", "top");
    assert.deepEqual(flipped.slotGeometry("top"), { ...kSquare, rotation: 2, mirrored: true });
    assert.deepEqual(flipped.slotGeometry("front"), kWide);
  });

  test("a triangle slot cannot mirror and is left unchanged", () => {
    const ramp = spreadRegion("free", {
      back: kSquare,
      left: { shape: "triangle", corner: "bottom-right", rect: kSquare }
    });
    assert.ok(ramp.canMirror("back"));
    assert.ok(!ramp.canMirror("left"));
    assert.equal(ramp.mirrored("horizontal", "left"), ramp);
    for (const region of [ramp.stack("back"), ramp.unfold()]) {
      assert.ok(!region.canMirror(), region.state);
      assert.equal(region.mirrored("horizontal"), region, region.state);
    }
  });
});
