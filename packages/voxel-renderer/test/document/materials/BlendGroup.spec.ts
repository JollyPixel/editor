// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  BlendGroup,
  BlendGroupList,
  type BlendGroupJSON
} from "../../../src/document/materials/index.ts";

describe("BlendGroup", () => {
  it("fills the defaults, drops duplicate exclusions and freezes itself", () => {
    const group = new BlendGroup({ id: "grass", exclude: ["sand", "sand"] });
    assert.deepEqual(group.toJSON(), {
      id: "grass",
      width: 8,
      pattern: "noise",
      priority: 0,
      exclude: ["sand"]
    });
    assert.ok(Object.isFrozen(group));
    assert.ok(Object.isFrozen(group.exclude));
  });

  it("rejects invalid settings", () => {
    for (const settings of [
      { id: "" },
      { width: 0 },
      { width: 65 },
      { width: 1.5 },
      { pattern: "blur" },
      { priority: 0.5 },
      { exclude: "sand" },
      { exclude: [""] }
    ]) {
      const json = { id: "a", ...settings };
      assert.throws(() => new BlendGroup(json as never), RangeError, JSON.stringify(json));
      assert.equal(BlendGroup.parse(json), null, JSON.stringify(json));
    }
    assert.equal(BlendGroup.parse(null), null);
    assert.equal(new BlendGroup({ id: "a", width: 64 }).width, 64);
  });

  it("bleeds onto equal and lower groups unless one excludes the other", () => {
    const cases: [name: string, bleeding: BlendGroupJSON, face: BlendGroupJSON, strength: number][] = [
      ["equal group", { id: "grass" }, { id: "dirt" }, 0.5],
      ["own group", { id: "grass" }, { id: "grass" }, 0],
      ["lower group", { id: "grass", priority: 2 }, { id: "dirt", priority: 1 }, 1],
      ["higher group", { id: "dirt", priority: 1 }, { id: "grass", priority: 2 }, 0],
      ["own exclusion", { id: "grass", exclude: ["sand"] }, { id: "sand" }, 0],
      ["face exclusion", { id: "sand" }, { id: "grass", exclude: ["sand"] }, 0]
    ];
    for (const [name, bleeding, face, strength] of cases) {
      assert.equal(new BlendGroup(bleeding).bleedOnto(new BlendGroup(face)), strength, name);
    }
  });

  it("derives a copy with changed settings", () => {
    const group = new BlendGroup({ id: "grass", exclude: ["sand"] });
    const wide = group.with({ width: 12 });
    assert.deepEqual(wide.toJSON(), { ...group.toJSON(), width: 12 });
    assert.ok(!group.equals(wide));
    assert.ok(!group.equals(group.with({ exclude: ["snow"] })));
    assert.ok(wide.equals(new BlendGroup(wide.toJSON())));
  });
});

describe("BlendGroupList", () => {
  it("returns a normalized command, or null when nothing changed", () => {
    const list = new BlendGroupList();
    const action = "blend-group-defined";
    const removal = { action: "blend-group-removed", groupId: "grass" } as const;
    assert.deepEqual(
      list.applyCommand({ action, group: { id: "grass" } }),
      { action, group: new BlendGroup({ id: "grass" }).toJSON() }
    );
    const { version } = list;
    assert.equal(list.applyCommand({ action, group: { id: "grass" } }), null);
    assert.equal(list.applyCommand({ action, group: { id: "grass", width: 0 } }), null);
    assert.equal(list.version, version);
    assert.deepEqual(list.applyCommand(removal), removal);
    assert.equal(list.applyCommand(removal), null);
    assert.equal(list.version, version + 1);
    assert.equal(list.size, 0);
  });

  it("skips invalid and duplicate entries on replace", () => {
    const list = new BlendGroupList([{ id: "grass", width: 3 }, { id: "grass" }, { id: "" }, 42]);
    assert.deepEqual(list.toJSON(), [new BlendGroup({ id: "grass", width: 3 }).toJSON()]);
    assert.equal(list.has("grass"), true);
    list.clear();
    assert.equal(list.has("grass"), false);
  });
});
