// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  DEFAULT_NORMAL_MAP_SETTINGS,
  PixelDocument,
  type NormalMapZone
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { NormalMapTarget } from "#src/normal/NormalMapTarget.ts";

function open(
  settings?: NormalMapZone["settings"]
) {
  const doc = new PixelDocument({ size: { x: 8, y: 8 } });
  doc.uv.create({
    id: "tile",
    width: 4,
    height: 4
  });
  doc.uv.select("tile");
  doc.enableNormalMap();
  if (settings !== undefined) {
    doc.assignNormalMapZone({ regionId: "tile", settings });
  }
  let commits = 0;
  doc.on("command", () => commits++);

  return {
    doc,
    commits: () => commits,
    zoneSettings: () => doc.normalMap?.findZone("tile")?.settings,
    target(): NormalMapTarget {
      const target = NormalMapTarget.fromSelection(doc);
      assert.ok(target);

      return target;
    }
  };
}

describe("NormalMapTarget", () => {
  test("is null while the normal map is off", () => {
    const { doc } = open();
    doc.disableNormalMap();

    assert.equal(NormalMapTarget.fromSelection(doc), null);
  });

  test("targets the zone of the selected region, or the texture defaults", () => {
    const defaults = open().target();
    assert.equal(defaults.zone, null);
    assert.equal(defaults.off, false);
    assert.deepEqual(defaults.settings, DEFAULT_NORMAL_MAP_SETTINGS);
    assert.equal(defaults.overrides("strength"), false);

    const zone = open({ strength: 6 }).target();
    assert.equal(zone.zone?.regionId, "tile");
    assert.deepEqual(zone.settings, { ...DEFAULT_NORMAL_MAP_SETTINGS, strength: 6 });
    assert.equal(zone.overrides("strength"), true);
    assert.equal(zone.overrides("border"), false);
  });

  test("an off zone shows the texture defaults", () => {
    const { doc, target } = open("off");
    doc.patchNormalMapDefaults({ strength: 3 });

    assert.equal(target().off, true);
    assert.equal(target().settings.strength, 3);
    assert.equal(target().overrides("strength"), false);
  });

  test("writes preview the defaults until the last one commits them", () => {
    const { doc, commits, target } = open();
    const written = target();

    written.write({ strength: 7 }, false);
    assert.equal(commits(), 0);
    assert.equal(doc.normals.config?.defaults.strength, 7);
    assert.equal(target().settings.strength, 7);

    written.write({ strength: 8 }, true);
    assert.equal(commits(), 1);
    assert.equal(doc.normalMap?.defaults.strength, 8);
    assert.equal(doc.normals.config, doc.normalMap);
  });

  test("writes patch the zone and reset drops one override", () => {
    const { target, zoneSettings } = open({ invert: true });

    target().write({ strength: 2 }, false);
    assert.equal(target().overrides("strength"), true);
    assert.deepEqual(zoneSettings(), { invert: true });

    target().write({ strength: 2 }, true);
    assert.deepEqual(zoneSettings(), { invert: true, strength: 2 });

    target().reset("strength");
    assert.deepEqual(zoneSettings(), { invert: true });
  });

  test("switchOff toggles the zone between off and inherited, never the defaults", () => {
    const { target, zoneSettings } = open({ strength: 2 });
    target().switchOff(true);
    assert.equal(zoneSettings(), "off");
    target().switchOff(false);
    assert.deepEqual(zoneSettings(), {});

    const defaults = open();
    defaults.target().switchOff(true);
    defaults.target().reset("strength");
    assert.equal(defaults.commits(), 0);
  });
});
