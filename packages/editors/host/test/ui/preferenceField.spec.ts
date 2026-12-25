// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { render } from "lit";

// Import Internal Dependencies
import {
  preferenceField,
  type InputPreference
} from "#src/ui/preferenceField.ts";
import { fire } from "../helpers/ui/elements.ts";

test("preferenceField edits each preference type with its own control", () => {
  const mode: InputPreference = {
    type: "enum",
    label: "Mode",
    default: "a",
    options: [
      { value: "a", label: "A" },
      { value: "b", label: "B" }
    ]
  };
  for (const [field, enumControl, tag, value] of [
    [{ type: "boolean", label: "On", default: false }, "select", "jolly-checkbox", true],
    [mode, "select", "jolly-select", "b"],
    [mode, "buttons", "jolly-button-group", "b"],
    [{ type: "range", label: "Speed", default: 1, min: 0, max: 4 }, "select", "jolly-slider", 3]
  ] satisfies [InputPreference, "select" | "buttons", string, unknown][]) {
    const assigned: unknown[] = [];
    const root = document.createElement("div");
    render(preferenceField(field, {
      key: "mode",
      value,
      descriptionDisplay: "caption",
      enumControl,
      assign: (next) => assigned.push(next)
    }), root);

    const control = root.querySelector("[data-preference=mode]");
    assert.equal(control?.localName, tag);
    assert.equal(Reflect.get(control, "value"), value);
    fire(control, "jolly-change", { value: field.default });
    assert.deepEqual(assigned, [field.default], tag);
  }
});
