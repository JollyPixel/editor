// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { SettingsEditEvent } from "../../../../src/shell/settings/SettingsEditEvent.ts";
import { ProjectLayers } from "../../../../src/shell/settings/project/ProjectLayers.ts";
import { mount } from "../../../helpers/elements.ts";

describe("ProjectLayers", () => {
  test("names the layer picked on the grid, showing the name each one has", async() => {
    using layers = await mount(Object.assign(new ProjectLayers(), {
      value: {
        render: ["World"],
        collision: ["Players"]
      }
    }));
    const edits: unknown[] = [];
    layers.element.addEventListener("settings-edit", (event) => {
      const { section, value } = event as SettingsEditEvent;
      edits.push([section, value]);
    });
    function field(): unknown[] {
      const name = layers.find("[data-field=render-layer-name]");

      return [Reflect.get(name, "value"), name.getAttribute("placeholder")];
    }

    assert.deepEqual(field(), ["World", "Layer 1"]);
    await layers.change("[data-field=render-layers]", 2);
    assert.deepEqual(field(), ["", "Layer 3"]);
    await layers.change("[data-field=render-layer-name]", " Water ");

    assert.deepEqual(edits, [
      ["layers", { render: ["World", "", "Water"], collision: ["Players"] }]
    ]);
  });
});
