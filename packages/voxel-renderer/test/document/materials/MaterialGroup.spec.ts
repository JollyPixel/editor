// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  MaterialGroup,
  MaterialGroupList
} from "../../../src/document/materials/index.ts";

// CONSTANTS
const kDefaultFinish = {
  roughness: 1,
  metalness: 0,
  emissive: "#000000",
  emissiveIntensity: 1,
  normalScale: 1,
  lightLevel: 0
};

describe("MaterialGroup", () => {
  it("fills the finish defaults and freezes itself", () => {
    const group = new MaterialGroup({ id: "gold" });
    assert.deepEqual(group.toJSON(), { id: "gold", ...kDefaultFinish });
    assert.equal(group.swatch, null);
    assert.ok(Object.isFrozen(group));
  });

  it("glows only with a non-black emissive and a positive intensity", () => {
    const cases = [
      [{}, false],
      [{ lightLevel: 15 }, false],
      [{ emissive: "#FF8000" }, true],
      [{ emissive: "#ff8000", emissiveIntensity: 0 }, false]
    ] as const;
    for (const [finish, glows] of cases) {
      assert.equal(new MaterialGroup({ id: "a", ...finish }).glows, glows, JSON.stringify(finish));
    }
  });

  it("rejects out of range values", () => {
    for (const fields of [
      { id: "" },
      { roughness: 1.5 },
      { metalness: -0.1 },
      { metalness: NaN },
      { emissive: "red" },
      { swatch: "gold" },
      { emissiveIntensity: -1 },
      { emissiveIntensity: Infinity },
      { normalScale: -0.5 },
      { normalScale: NaN },
      { lightLevel: -1 },
      { lightLevel: 16 },
      { lightLevel: 7.5 }
    ]) {
      const json = { id: "a", ...fields };
      const [name] = Object.entries(fields).map(String);
      assert.throws(() => new MaterialGroup(json), RangeError, name);
      assert.equal(MaterialGroup.parse(json), null, name);
    }
    assert.equal(MaterialGroup.parse("gold"), null);
    assert.equal(MaterialGroup.parse(null), null);
  });

  it("derives a copy that differs by any changed field, colours in lower case", () => {
    const group = new MaterialGroup({ id: "gold", roughness: 0.3, swatch: "#FFAA00" });
    const changes = {
      roughness: 0.5,
      metalness: 1,
      emissive: "#ff8800",
      emissiveIntensity: 2,
      normalScale: 0,
      lightLevel: 15,
      swatch: "#00aaff"
    };
    for (const [field, value] of Object.entries(changes)) {
      const input = typeof value === "string" ? value.toUpperCase().replace("X", "x") : value;
      const changed = group.with({ [field]: input });
      assert.deepEqual(changed.toJSON(), {
        ...kDefaultFinish,
        id: "gold",
        roughness: 0.3,
        swatch: "#ffaa00",
        [field]: value
      });
      assert.ok(!group.equals(changed), field);
      assert.ok(changed.equals(new MaterialGroup(changed.toJSON())), field);
    }
  });

  it("applies its finish to a material, without the swatch", () => {
    const group = new MaterialGroup({
      id: "gold",
      roughness: 0.25,
      metalness: 0.75,
      emissive: "#ff0000",
      emissiveIntensity: 2,
      normalScale: 0.5,
      swatch: "#ffaa00"
    });
    const standard = new THREE.MeshStandardMaterial();
    const lambert = new THREE.MeshLambertMaterial();
    for (const material of [standard, lambert]) {
      group.applyMaterialFinish(material);
      assert.equal(material.emissive.getHexString(), "ff0000", material.type);
      assert.equal(material.emissiveIntensity, 2, material.type);
      assert.deepEqual(material.normalScale.toArray(), [0.5, 0.5], material.type);
      assert.equal(material.color.getHexString(), "ffffff", material.type);
    }
    assert.deepEqual([standard.roughness, standard.metalness], [0.25, 0.75]);
    assert.equal("roughness" in lambert, false);
  });
});

describe("MaterialGroupList", () => {
  it("reports whether a definition or a removal changed the list", () => {
    const list = new MaterialGroupList();
    const { version } = list;
    assert.equal(list.define({ id: "gold", metalness: 1 }), true);
    assert.equal(list.define({ id: "gold", metalness: 1 }), false);
    assert.equal(list.define({ id: "gold", metalness: 2 }), false);
    assert.equal(list.version, version + 1);
    assert.equal(list.define(new MaterialGroup({ id: "gold" })), true);
    assert.equal(list.get("gold")?.metalness, 0);
    assert.equal(list.remove("gold"), true);
    assert.equal(list.remove("gold"), false);
    assert.equal(list.version, version + 3);
    assert.equal(list.size, 0);
  });

  it("applies commands, returning the parsed definition or null", () => {
    const list = new MaterialGroupList();
    const action = "material-group-defined";
    const removal = { action: "material-group-removed", groupId: "gold" } as const;
    assert.deepEqual(
      list.applyCommand({ action, group: { id: "gold", metalness: 1 } }),
      { action, group: new MaterialGroup({ id: "gold", metalness: 1 }).toJSON() }
    );
    assert.equal(list.applyCommand({ action, group: { id: "bad", roughness: 4 } }), null);
    assert.deepEqual(list.applyCommand(removal), removal);
    assert.equal(list.applyCommand(removal), null);
    assert.equal(list.has("gold"), false);
  });

  it("skips invalid and duplicate entries on replace", () => {
    const gold = { id: "gold", metalness: 1 };
    const list = new MaterialGroupList([gold, { id: "gold" }, { id: "bad", roughness: 4 }, 42]);
    assert.deepEqual([...list.ids()], ["gold"]);
    assert.deepEqual(list.toJSON(), [new MaterialGroup(gold).toJSON()]);
  });
});
