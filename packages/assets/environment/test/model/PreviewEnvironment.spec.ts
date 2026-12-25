// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Systems } from "@jolly-pixel/ecs";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import {
  EnvironmentDocument,
  environmentOpener,
  PreviewEnvironment
} from "#src/network/client.ts";

// CONSTANTS
const { studio: kPreset, night: kNight } = Systems.ENVIRONMENT_PRESETS;
const kDawn = { id: "dawn", kind: "environment", path: "Dawn.environment.json" };

function createPreview() {
  const records = new Map([
    ["night", { id: "night", kind: "environment", path: "skies/Night.environment.json" }],
    ["map", { id: "map", kind: "voxelmap", path: "maps/Level.voxelmap.json" }],
    ["dawn", kDawn],
    ["raw", { id: "raw", kind: "environment", path: "skies/Haze" }]
  ]);
  const documents = {
    night: new EnvironmentDocument(),
    dawn: new EnvironmentDocument()
  };
  const released: string[] = [];
  const catalog = Object.assign(new Emitter<{ change: () => void; }>(), {
    records: () => records.values(),
    record: (assetId: string) => records.get(assetId)
  });
  const open = environmentOpener({
    catalog,
    assets: {
      open: (_kind, assetId) => {
        return {
          document: documents[assetId as keyof typeof documents],
          release: () => released.push(assetId)
        };
      }
    }
  });
  const preview = new PreviewEnvironment({ catalog, open });
  const changes: string[] = [];
  preview.subscribe("change", () => changes.push(preview.value));

  return { preview, records, catalog, documents, released, changes };
}

describe("PreviewEnvironment", () => {
  test("offers the lighting preset, then the project's environments by name", () => {
    assert.deepEqual(createPreview().preview.options(), [
      { value: "", label: "Lighting preset" },
      { value: "dawn", label: "Dawn" },
      { value: "raw", label: "Haze" },
      { value: "night", label: "Night" }
    ]);
  });

  test("shows the preset until it is given an environment that opens", () => {
    const { preview, records, changes } = createPreview();
    records.delete("dawn");

    for (const value of ["", "map", "dawn"]) {
      preview.choose(value);
      assert.equal(preview.value, "", value);
      assert.equal(preview.linked, false, value);
      assert.equal(preview.resolve(kPreset, { reflections: true }), kPreset, value);
    }
    assert.equal(changes.length, 3);

    records.set("dawn", kDawn);
    preview.choose("dawn");
    assert.equal(preview.value, "dawn");
    assert.equal(preview.linked, true);
  });

  test("follows the chosen environment until another is chosen or it is disposed", () => {
    const { preview, catalog, documents, released, changes } = createPreview();

    preview.choose("night");
    preview.choose("night");
    assert.equal(changes.length, 1);
    documents.night.change({ sky: { kind: "day" } });
    documents.night.load(kNight);
    catalog.emit("change");
    assert.equal(changes.length, 4);
    assert.deepEqual(preview.resolve(kPreset, { reflections: true }), kNight);

    preview.choose("");
    preview.choose("dawn");
    documents.night.change({ sky: { kind: "day" } });
    documents.night.load(kNight);
    assert.equal(changes.length, 6);
    assert.deepEqual(released, ["night"]);

    preview.dispose();
    documents.dawn.change({ sky: { kind: "day" } });
    catalog.emit("change");
    assert.equal(changes.length, 6);
    assert.deepEqual(released, ["night", "dawn"]);
  });

  test("turns reflections off without changing their intensity", () => {
    assert.deepEqual(createPreview().preview.resolve(kPreset, { reflections: false }), {
      ...kPreset,
      reflections: { kind: "none", intensity: kPreset.reflections.intensity }
    });
  });
});
