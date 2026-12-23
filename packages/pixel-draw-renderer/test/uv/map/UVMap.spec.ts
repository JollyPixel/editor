// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  freeData,
  makeRect,
  makeUvMap,
  recordEvents,
  stackedData
} from "../../helpers/uv/map.ts";

// CONSTANTS
const kSize = {
  width: 4,
  height: 4
};

describe("UVMap create", () => {
  test("places a stacked region at the origin, then cascades with another color", () => {
    const map = makeUvMap();
    const created = recordEvents(map, "region-created");
    const first = map.create(kSize);
    const second = map.create(kSize);
    const third = map.create(kSize);

    assert.equal(first.state, "stacked");
    assert.deepEqual([first, second, third].map((region) => region.bounds), [
      makeRect(0, 0),
      makeRect(16, 0),
      makeRect(0, 16)
    ]);
    assert.match(first.color, /^#[0-9a-f]{6}$/i);
    assert.notEqual(first.color, second.color);
    assert.notEqual(first.id, second.id);
    assert.deepEqual(created, [{ region: first }, { region: second }, { region: third }]);
    assert.deepEqual([...map], [first, second, third]);
  });

  test("takes an explicit identity and clamps the size to the canvas", () => {
    const map = makeUvMap({ x: 4, y: 4 });
    const region = map.create({ id: "own", color: "#123456", name: "Grass", width: 100, height: 0 });
    assert.deepEqual(region.toJSON(), {
      name: "Grass",
      ...stackedData("own", makeRect(0, 0, 4, 1)),
      color: "#123456"
    });
  });

  test("gives custom slots their own shape and size, in the requested state", () => {
    const ramp = {
      width: 8,
      height: 8,
      activeSlots: ["back", "side", "top"],
      slotGeometries: {
        side: { shape: "triangle", corner: "bottom-right" },
        top: { shape: "rectangle", width: 0, height: 10_000 }
      }
    } as const;
    const side = { shape: "triangle", corner: "bottom-right", rect: makeRect(0, 0, 8) };

    const free = makeUvMap().create(ramp);
    assert.equal(free.state, "free");
    assert.deepEqual(free.listSlots(), [
      { slot: "back", geometry: makeRect(0, 0, 8) },
      { slot: "side", geometry: side },
      { slot: "top", geometry: makeRect(0, 0, 1, 32) }
    ]);

    const stacked = makeUvMap().create({ ...ramp, state: "stacked" });
    assert.deepEqual(stacked.listSlots(), [{ slot: null, geometry: makeRect(0, 0, 8) }]);
    assert.deepEqual(stacked.toJSON().activeFaces, ramp.activeSlots);
    assert.deepEqual(stacked.toJSON().faces?.side, side);
    assert.deepEqual(stacked.free().slotRect("top"), makeRect(0, 0, 1, 32));
  });
});

describe("UVMap restore", () => {
  test("adds a region as given, without moving the cascade", () => {
    const map = makeUvMap();
    const created = recordEvents(map, "region-created");
    const data = freeData("r1", { front: makeRect(3, 3), top: makeRect(8, 0) });
    const stored = map.restore(data);

    assert.deepEqual(stored.toJSON(), { ...data, activeFaces: ["front", "top"] });
    assert.equal(map.get("r1"), stored);
    assert.equal(created.length, 1);
    assert.deepEqual(map.create(kSize).bounds, makeRect(0, 0));
  });

  test("reports a known id as a state change", () => {
    const map = makeUvMap();
    const region = map.create({ id: "r1", ...kSize });
    map.on("region-created", () => assert.fail("region-created"));
    const changed = recordEvents(map, "region-state-changed");

    map.restore({ ...region.toJSON(), color: "#123456" });
    assert.deepEqual(changed.map(({ previous }) => previous.color), [region.color]);
    assert.deepEqual([...map].map(({ color }) => color), ["#123456"]);
    assert.equal(map.restoreState(stackedData("missing", makeRect(0, 0))), false);
  });
});

describe("UVMap delete and clear", () => {
  test("delete removes the region, and its selection", () => {
    const map = makeUvMap();
    const region = map.restore(freeData("r1", { front: makeRect(0, 0), top: makeRect(4, 0) }));
    map.select("r1", "top");
    const deleted = recordEvents(map, "region-deleted");
    const selected = recordEvents(map, "selection-changed");

    assert.equal(map.delete("missing"), false);
    assert.equal(map.delete("r1"), true);
    assert.equal(map.get("r1"), undefined);
    assert.deepEqual(deleted, [{ region }]);
    assert.deepEqual(selected, [{ selectedRegionId: null, selectedSlot: null }]);
  });

  test("clear deletes every region before a single selection and change event", () => {
    const map = makeUvMap();
    const first = map.create(kSize);
    map.create(kSize);
    map.select(first.id);
    const events: string[] = [];
    for (const type of ["region-deleted", "selection-changed", "changed"] as const) {
      map.on(type, () => events.push(type));
    }
    map.clear();

    assert.deepEqual(events, ["region-deleted", "region-deleted", "selection-changed", "changed"]);
    const { bounds, color } = map.create(kSize);
    assert.deepEqual([bounds, color], [first.bounds, first.color], "placement and colors start over");
  });

  test("clear terminates when a listener restores a region", () => {
    const map = makeUvMap();
    const first = map.create(kSize);
    map.create(kSize);
    map.on("region-deleted", ({ region }) => region.id === first.id && map.restore(region));
    map.clear();

    assert.deepEqual([...map], [first]);
  });

  test("a filtered clear keeps the other regions and the cascade", () => {
    const map = makeUvMap();
    const kept = map.create(kSize);
    const gone = map.create(kSize);
    map.clear((region) => region === gone);

    assert.deepEqual([...map], [kept]);
    assert.deepEqual(map.create(kSize).bounds, makeRect(0, 16));
  });
});

describe("UVMap state and name", () => {
  test("a transition reports the previous region, a redundant one nothing", () => {
    const map = makeUvMap();
    const region = map.create(kSize);
    const changed = recordEvents(map, "region-state-changed");
    for (const state of ["free", "unfolded", "stacked"] as const) {
      const previous = map.get(region.id)?.toJSON();
      assert.equal(map.applyState(region.id, state), true, state);
      assert.equal(map.applyState(region.id, state), false, `already ${state}`);
      const [event, ...rest] = changed.splice(0);
      assert.equal(event.region, map.get(region.id), state);
      assert.deepEqual(event.previous, previous, state);
      assert.equal(event.net, state === "unfolded" ? map.net : null, state);
      assert.deepEqual(rest, [], state);
    }
    assert.equal(map.applyState("missing", "free"), false);
    assert.equal(map.unfold("missing"), false);
  });

  test("stacking on a face uses its rectangle, restoreState brings the faces back", () => {
    const map = makeUvMap();
    const region = map.restore(freeData("r1", { front: makeRect(0, 0), top: makeRect(12, 12) }));
    assert.equal(map.applyState("r1", "stacked", "top"), true);
    assert.deepEqual(map.get("r1")?.bounds, makeRect(12, 12));

    map.on("region-created", () => assert.fail("region-created"));
    assert.equal(map.restoreState(region.toJSON()), true);
    assert.deepEqual(map.get("r1")?.toJSON(), region.toJSON());
  });

  test("rename changes only the name, keeping the selection", () => {
    const map = makeUvMap();
    const data = { ...freeData("r1", { front: makeRect(0, 0), top: makeRect(12, 12) }), name: "Torso" };
    const before = map.restore(data).toJSON();
    map.select("r1", "top");
    const changed = recordEvents(map, "region-state-changed");

    assert.equal(map.rename("r1", "Torso"), false);
    assert.equal(map.rename("missing", "Chest"), false);
    assert.equal(map.rename("r1", "Chest"), true);
    assert.deepEqual(map.get("r1")?.toJSON(), { ...before, name: "Chest" });
    assert.deepEqual(changed.map(({ previous }) => previous.name), ["Torso"]);
    assert.deepEqual([map.selectedRegionId, map.selectedSlot], ["r1", "top"]);
  });
});
