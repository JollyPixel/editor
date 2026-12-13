// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  makeUvMap,
  type EventPayload
} from "../../helpers/uv/map.ts";

describe("UVMap — free / stack", () => {
  test("free emits region-state-changed carrying the previous region", () => {
    const map = makeUvMap();
    const region = map.create({ width: 4, height: 4 });
    const events: EventPayload<"region-state-changed">[] = [];
    map.on("region-state-changed", (e) => events.push(e));

    map.applyState(region.id, "free");

    assert.strictEqual(events.length, 1);
    assert.strictEqual(events[0].region, map.get(region.id));
    assert.deepStrictEqual(events[0].previous, region.toJSON());
  });

  test("stack uses the requested face as the shared rectangle", () => {
    const map = makeUvMap();
    const region = map.create({ width: 4, height: 4 });
    map.applyState(region.id, "free");
    map.move(region.id, { x: 12, y: 12, width: 4, height: 4 }, "top");

    assert.ok(map.applyState(region.id, "stacked", "top"));

    const stored = map.get(region.id);
    assert.ok(stored);
    assert.strictEqual(stored.state, "stacked");
    assert.deepStrictEqual(stored.slotRect("front"), { x: 12, y: 12, width: 4, height: 4 });
  });

  test("returns false for an unknown id or a redundant transition", () => {
    const map = makeUvMap();
    const region = map.create({ width: 4, height: 4 });

    assert.ok(!map.applyState("no-such", "free"));
    assert.ok(!map.applyState(region.id, "stacked"), "already stacked");
    assert.ok(map.applyState(region.id, "free"));
    assert.ok(!map.applyState(region.id, "free"), "already free");
    assert.ok(map.applyState(region.id, "unfolded"));
    assert.ok(!map.applyState(region.id, "unfolded"), "already unfolded");
  });

  test("restoreState puts a whole region back without a create/delete cycle", () => {
    const map = makeUvMap();
    const region = map.create({ width: 4, height: 4 });
    map.applyState(region.id, "free");
    map.move(region.id, { x: 12, y: 12, width: 4, height: 4 }, "top");
    const uvRegion = map.get(region.id);
    assert.ok(uvRegion);
    const before = uvRegion.toJSON();

    map.applyState(region.id, "stacked");
    const created: string[] = [];
    map.on("region-created", (e) => created.push(e.region.id));

    assert.ok(map.restoreState(before));

    const stored = map.get(region.id);
    assert.ok(stored);
    assert.strictEqual(stored.state, "free");
    assert.deepStrictEqual(
      stored.slotRect("top"),
      { x: 12, y: 12, width: 4, height: 4 },
      "the previous face layout must come back"
    );
    assert.deepStrictEqual(created, [], "restoring state is not a creation");
  });

  test("restoreState returns false for an unknown id", () => {
    const map = makeUvMap();

    assert.ok(
      !map.restoreState({
        state: "stacked",
        id: "no-such",
        color: "#000",
        rect: { x: 0, y: 0, width: 1, height: 1 }
      })
    );
  });
});

describe("UVMap rename", () => {
  test("renames a region and emits region-state-changed", () => {
    const map = makeUvMap();
    const region = map.create({ name: "Torso", width: 4, height: 4 });
    const events: EventPayload<"region-state-changed">[] = [];
    map.on("region-state-changed", (e) => events.push(e));

    assert.ok(map.rename(region.id, "Chest"));

    const uvRegion = map.get(region.id);
    assert.ok(uvRegion);
    assert.strictEqual(uvRegion.name, "Chest");
    assert.strictEqual(events.length, 1);
    assert.strictEqual(events[0].region, map.get(region.id));
    assert.strictEqual(events[0].previous.name, "Torso");
  });

  test("keeps the layout, color and selection of the region", () => {
    const map = makeUvMap();
    const region = map.create({ name: "Torso", width: 4, height: 4 });
    map.applyState(region.id, "free");
    map.move(region.id, { x: 24, y: 24, width: 4, height: 4 }, "top");
    map.select(region.id, "top");
    const uvRegion = map.get(region.id);
    assert.ok(uvRegion);
    const before = uvRegion.toJSON();

    map.rename(region.id, "Chest");

    const regionUvRegion = map.get(region.id);
    assert.ok(regionUvRegion);
    assert.deepStrictEqual(
      regionUvRegion.toJSON(),
      { ...before, name: "Chest" }
    );
    assert.strictEqual(map.selectedRegionId, region.id);
    assert.strictEqual(map.selectedSlot, "top");
  });

  test("returns false without emitting when the name is unchanged", () => {
    const map = makeUvMap();
    const region = map.create({ name: "Torso", width: 4, height: 4 });
    const events: EventPayload<"region-state-changed">[] = [];
    map.on("region-state-changed", (e) => events.push(e));

    assert.ok(!map.rename(region.id, "Torso"));
    assert.deepStrictEqual(events, []);
  });

  test("returns false for an unknown id", () => {
    const map = makeUvMap();

    assert.ok(!map.rename("no-such", "Chest"));
  });
});
