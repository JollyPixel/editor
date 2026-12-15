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
import type { SnapControl } from "#src/ui/SnapControl.ts";
import "#src/ui/SnapControl.ts";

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
  const control = document.createElement("jolly-editor-snap-control");
  control.preferences = preferences;
  control.scope = kScope;
  control.settings = ["snapMove", "snapTo", "unknown"];
  control.label = "Snap (G)";
  document.body.append(control);
  await control.updateComplete;

  return { preferences, control };
}

function magnet(
  control: SnapControl
): Button {
  const button = control.renderRoot.querySelector<Button>("jolly-button[data-tool=\"snap\"]");
  assert.ok(button);

  return button;
}

function change(
  control: SnapControl,
  key: string,
  value: unknown
): void {
  const field = control.renderRoot.querySelector(`[data-preference="${key}"]`);
  assert.ok(field);
  field.dispatchEvent(new CustomEvent("jolly-change", { detail: { value } }));
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("SnapControl", () => {
  test("draws nothing without a scope", async() => {
    const control = document.createElement("jolly-editor-snap-control");
    document.body.append(control);
    await control.updateComplete;

    assert.equal(control.renderRoot.querySelector(".group"), null);
  });

  test("flips the toggled field from the magnet", async() => {
    const { preferences, control } = await mount();
    assert.equal(magnet(control).pressed, false);
    assert.equal(magnet(control).title, "Snap (G)");

    magnet(control).click();
    await control.updateComplete;

    assert.equal(preferences.values(kScope).snap, true);
    assert.equal(magnet(control).pressed, true);
  });

  test("follows another toggled field and changes made elsewhere", async() => {
    const { preferences, control } = await mount();

    control.toggle = "snapAnimate";
    await control.updateComplete;
    assert.equal(magnet(control).pressed, true);

    preferences.receive("test", { snapAnimate: false });
    await control.updateComplete;
    assert.equal(magnet(control).pressed, false);
  });

  test("lines the popover up with the magnet rather than the arrow", async() => {
    const { control } = await mount();
    const group = control.renderRoot.querySelector<HTMLElement>(".group");
    const trigger = control.renderRoot.querySelector<HTMLElement>(".trigger");
    const popover = control.renderRoot.querySelector<HTMLElement>(".popover");
    assert.ok(group && trigger && popover);
    group.getBoundingClientRect = () => new window.DOMRect(100, 4, 43, 26);
    trigger.getBoundingClientRect = () => new window.DOMRect(127, 4, 16, 26);
    Object.assign(popover, { matches: (selector: string) => selector === ":popover-open" });

    popover.dispatchEvent(Object.assign(new Event("toggle"), { newState: "open" }));

    assert.equal(popover.style.left, "100px");
  });

  test("lists the known settings in the given order and writes their changes", async() => {
    const { preferences, control } = await mount();
    const keys = [...control.renderRoot.querySelectorAll<HTMLElement>("[data-preference]")]
      .map((field) => field.dataset.preference);
    assert.deepEqual(keys, ["snapMove", "snapTo"]);

    change(control, "snapMove", 0.5);
    change(control, "snapTo", "pivot");

    const { snapMove, snapTo } = preferences.values(kScope);
    assert.deepEqual([snapMove, snapTo], [0.5, "pivot"]);
  });
});
