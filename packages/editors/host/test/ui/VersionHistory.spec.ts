// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  readDetail,
  type Button,
  type JollyChangeDetail
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import type { VersionHistory } from "#src/ui/VersionHistory.ts";
import "#src/ui/VersionHistory.ts";
import type { VersionEntry } from "#src/ui/versionEntries.ts";

// CONSTANTS
const kEntries: VersionEntry[] = [
  {
    name: null,
    label: "Current",
    detail: "Live version",
    restorePoint: false
  },
  {
    name: "v2",
    label: "v2",
    detail: "04/12 · before lighting",
    restorePoint: false
  },
  {
    name: "v1",
    label: "v1",
    detail: "02/12",
    restorePoint: false
  },
  {
    name: "restore/4",
    label: "Before restore",
    detail: "01/12",
    restorePoint: true
  }
];

async function mount(
  canSave = true
): Promise<VersionHistory> {
  const element = document.createElement("jolly-editor-version-history");
  element.entries = kEntries;
  element.canSave = canSave;
  document.body.append(element);
  await element.updateComplete;

  return element;
}

function rows(
  element: VersionHistory
): HTMLButtonElement[] {
  return [...element.renderRoot.querySelectorAll<HTMLButtonElement>(".row")];
}

function parts(
  element: VersionHistory
) {
  const triggerButton = element.renderRoot.querySelector<HTMLButtonElement>(".trigger");
  assert.ok(triggerButton);

  const popoverElement = element.renderRoot.querySelector<HTMLElement>(".popover");
  assert.ok(popoverElement);

  return {
    trigger: triggerButton,
    popover: popoverElement
  };
}

function openNatively(
  popover: HTMLElement
): void {
  for (const type of ["beforetoggle", "toggle"]) {
    popover.dispatchEvent(Object.assign(new Event(type), { newState: "open" }));
  }
}

describe("VersionHistory", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  test("counts the tags on its button, leaving out the current version and restore points", async() => {
    const element = await mount();

    assert.equal(element.renderRoot.querySelector(".count")?.textContent, "2");
  });

  test("lists every version and marks the one shown", async() => {
    const element = await mount();

    assert.deepEqual(
      rows(element).map((row) => [
        row.dataset.version,
        row.querySelector(".label")?.textContent,
        row.getAttribute("aria-current")
      ]),
      [
        ["", "Current", "true"],
        ["v2", "v2", null],
        ["v1", "v1", null],
        ["restore/4", "Before restore", null]
      ]
    );
    assert.ok(rows(element)[3].classList.contains("restore-point"));
  });

  test("emits the picked version, and nothing for the one already shown", async() => {
    const element = await mount();
    const picked: Array<string | null> = [];
    element.addEventListener("jolly-change", (event) => {
      const detail = readDetail<JollyChangeDetail<string | null>>(event);
      assert.ok(detail);
      picked.push(detail.value);
    });

    rows(element)[0].click();
    rows(element)[2].click();

    assert.deepEqual(picked, ["v1"]);
  });

  test("arrows move between the versions and stop at the ends", async() => {
    const element = await mount();
    const root = element.shadowRoot;
    assert.ok(root);
    const [first, second, , last] = rows(element);

    first.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    const down = root.activeElement;
    last.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));

    assert.equal(down, second);
    assert.equal(root.activeElement, last);
  });

  test("opens its list when the pointer rests on its button, without taking focus", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const element = await mount();
    const { popover, trigger } = parts(element);
    const show = t.mock.fn(() => openNatively(popover));
    Object.assign(popover, { showPopover: show });

    trigger.dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }));
    t.mock.timers.tick(200);

    assert.equal(show.mock.callCount(), 1);
    const root = element.shadowRoot;
    assert.ok(root);
    assert.equal(root.activeElement, null);
  });

  test("focuses the version shown when its button opens the list", async() => {
    const element = await mount();

    openNatively(parts(element).popover);

    assert.equal(element.shadowRoot?.activeElement, rows(element)[0]);
  });

  test("Save version emits jolly-save and follows the tag right", async() => {
    const element = await mount();
    let saves = 0;
    element.addEventListener("jolly-save", () => {
      saves += 1;
    });
    const save = element.renderRoot.querySelector<Button>("#save-version");
    assert.ok(save);

    save.click();
    element.canSave = false;
    await element.updateComplete;

    assert.equal(saves, 1);
    assert.equal(save.disabled, true);
  });
});
