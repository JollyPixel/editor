// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ChunkViewport,
  type ChunkViewportOptions
} from "../../../src/view/chunks/ChunkViewport.ts";
import { CoarseLevels } from "../../../src/view/chunks/CoarseLevels.ts";
import { ViewDistance } from "../../../src/view/options/index.ts";

function makeViewport(
  options: Partial<ChunkViewportOptions> = {}
): ChunkViewport {
  return new ChunkViewport({
    focus: { x: 2, y: 2, z: 2 },
    viewDistance: ViewDistance.Unlimited,
    policy: "hide",
    chunkSize: 4,
    ...options
  });
}

function originAt(
  x: number
) {
  return { x, y: 0, z: 0 };
}

describe("ChunkViewport", () => {
  it("contains every chunk without a focus or a view distance", () => {
    const viewDistance = new ViewDistance({ chunks: 1 });
    for (const viewport of [makeViewport({ focus: null, viewDistance }), makeViewport()]) {
      assert.equal(viewport.unbounded, true);
      assert.equal(viewport.contains(originAt(400), false), true);
    }
  });

  it("contains chunks by their center, retaining those within the hysteresis", () => {
    const viewport = makeViewport({ viewDistance: new ViewDistance({ chunks: 1, hysteresis: 1 }) });
    assert.equal(viewport.unbounded, false);
    for (const [x, admitted, retained] of [
      [0, true, true],
      [4, true, true],
      [5, false, true],
      [8, false, true],
      [16, false, false]
    ] as const) {
      assert.equal(viewport.contains(originAt(x), false), admitted, `admits ${x}`);
      assert.equal(viewport.contains(originAt(x), true), retained, `retains ${x}`);
    }
  });

  it("measures the squared distance from the focus to a chunk center", () => {
    assert.equal(makeViewport().distanceSquaredTo(originAt(0)), 0);
    assert.equal(makeViewport().distanceSquaredTo({ x: 4, y: 4, z: 8 }), 96);
    assert.equal(makeViewport({ focus: null }).distanceSquaredTo(originAt(4)), 0);
  });

  it("reports a focus moved by half a chunk or more on any axis", () => {
    const viewport = makeViewport({ focus: originAt(0) });
    assert.equal(viewport.focusMovedFrom(null), true);
    assert.equal(viewport.focusMovedFrom({ x: 1, y: 1, z: 1 }), false);
    for (const last of [{ x: 2, y: 0, z: 0 }, { x: 0, y: -2, z: 0 }, { x: 0, y: 0, z: 2 }]) {
      assert.equal(viewport.focusMovedFrom(last), true, JSON.stringify(last));
    }
  });

  it("differs once a setting changes or the focus moved", () => {
    const previous = makeViewport({ farDistance: 6 });
    const cases: [Partial<ChunkViewportOptions>, boolean][] = [
      [{}, false],
      [{ focus: { x: 3, y: 2, z: 2 } }, false],
      [{ focus: { x: 4, y: 2, z: 2 } }, true],
      [{ viewDistance: new ViewDistance({ chunks: 2 }) }, true],
      [{ policy: "unload" }, true],
      [{ farDistance: 8 }, true],
      [{ coarse: CoarseLevels.from([4]) }, true]
    ];
    for (const [change, expected] of cases) {
      const next = makeViewport({ farDistance: 6, ...change });
      assert.equal(next.differsFrom(previous), expected, JSON.stringify(change));
    }
    assert.equal(previous.differsFrom(null), true);
  });

  it("copies the focus so a caller may keep mutating its vector", () => {
    const focus = originAt(0);
    const viewport = makeViewport({ focus });
    focus.x = 100;
    assert.deepEqual(viewport.focus, originAt(0));
  });

  it("flags chunks beyond farDistance until they come half a chunk closer", () => {
    const viewport = makeViewport({ farDistance: 6 });
    for (const [x, fromNear, fromFar] of [
      [3, false, false],
      [5, false, true],
      [8, true, true]
    ] as const) {
      assert.equal(viewport.isFar(originAt(x)), fromNear, `near ${x}`);
      assert.equal(viewport.isFar(originAt(x), true), fromFar, `far ${x}`);
    }
    for (const plain of [makeViewport(), makeViewport({ focus: null, farDistance: 1 })]) {
      assert.equal(plain.detailed, false);
      assert.equal(plain.isFar(originAt(40)), false);
    }
  });
});
