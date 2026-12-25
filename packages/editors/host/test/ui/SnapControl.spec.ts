// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  Preferences,
  definePreferences
} from "@jolly-pixel/preferences";
import type { Button } from "@jolly-pixel/ui";

// Import Internal Dependencies
import "#src/ui/SnapControl.ts";
import {
  find,
  fire,
  mountElement
} from "../helpers/ui/elements.ts";

// CONSTANTS
const kScope = definePreferences({
  name: "test",
  label: "Test",
  fields: {
    snap: {
      type: "boolean",
      label: "Snap",
      default: false
    },
    snapAnimate: {
      type: "boolean",
      label: "Snap poses",
      default: true
    },
    snapTo: {
      type: "enum",
      label: "Snap to",
      options: [
        { value: "faces", label: "Faces" },
        { value: "pivot", label: "Pivot" }
      ],
      default: "faces"
    },
    snapMove: {
      type: "range",
      label: "Move step",
      min: 0.05,
      max: 10,
      step: 0.05,
      default: 1
    }
  }
});

async function mount() {
  const preferences = new Preferences();
  const control = await mountElement("jolly-editor-snap-control", {
    preferences,
    scope: kScope,
    settings: ["snapMove", "snapTo", "snapAnimate", "unknown"],
    label: "Snap (G)"
  });

  return {
    preferences,
    control,
    magnet: find<Button>(control, "jolly-button[data-tool=snap]")
  };
}

describe("SnapControl", () => {
  afterEach(() => document.body.replaceChildren());

  test("draws nothing without a scope", async() => {
    const control = await mountElement("jolly-editor-snap-control");

    assert.equal(control.renderRoot.querySelector(".group"), null);
  });

  test("flips the toggled field from the magnet, and follows changes made elsewhere", async() => {
    const { preferences, control, magnet } = await mount();
    assert.equal(magnet.title, "Snap (G)");
    assert.equal(magnet.pressed, false);

    magnet.click();
    await control.updateComplete;
    assert.equal(preferences.values(kScope).snap, true);
    assert.equal(magnet.pressed, true);

    control.toggle = "snapAnimate";
    preferences.receive("test", { snapAnimate: false });
    await control.updateComplete;
    assert.equal(magnet.pressed, false);
  });

  test("lines the popover up with the magnet rather than the arrow", async() => {
    const { control } = await mount();
    const popover = find(control, ".popover");
    find(control, ".group").getBoundingClientRect = () => new window.DOMRect(100, 4, 43, 26);
    find(control, ".trigger").getBoundingClientRect = () => new window.DOMRect(127, 4, 16, 26);
    Object.assign(popover, { matches: (selector: string) => selector === ":popover-open" });

    popover.dispatchEvent(Object.assign(new Event("toggle"), { newState: "open" }));

    assert.equal(popover.style.left, "100px");
  });

  test("lists the known settings in the given order and writes their changes", async() => {
    const { preferences, control } = await mount();
    const fields = [...control.renderRoot.querySelectorAll<HTMLElement>("[data-preference]")];
    assert.deepEqual(fields.map(({ dataset }) => dataset.preference), ["snapMove", "snapTo", "snapAnimate"]);

    for (const [index, value] of [0.5, "pivot", false].entries()) {
      fire(fields[index], "jolly-change", { value });
    }

    assert.deepEqual(preferences.overrides("test"), {
      snapMove: 0.5,
      snapTo: "pivot",
      snapAnimate: false
    });
  });
});
