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
  return [...element.shadowRoot!.querySelectorAll<HTMLButtonElement>(".row")];
}

describe("VersionHistory", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  test("counts the tags on its button, leaving out the current version and restore points", async() => {
    const element = await mount();

    assert.equal(element.shadowRoot!.querySelector(".count")?.textContent, "2");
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
      picked.push(readDetail<JollyChangeDetail<string | null>>(event)!.value);
    });

    rows(element)[0].click();
    rows(element)[2].click();

    assert.deepEqual(picked, ["v1"]);
  });

  test("arrows move between the versions and stop at the ends", async() => {
    const element = await mount();
    const root = element.shadowRoot!;
    const [first, second, , last] = rows(element);

    first.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    const down = root.activeElement;
    last.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));

    assert.equal(down, second);
    assert.equal(root.activeElement, last);
  });

  test("Save version emits jolly-save and follows the tag right", async() => {
    const element = await mount();
    let saves = 0;
    element.addEventListener("jolly-save", () => {
      saves += 1;
    });
    const save = element.shadowRoot!.querySelector<Button>("#save-version")!;

    save.click();
    element.canSave = false;
    await element.updateComplete;

    assert.equal(saves, 1);
    assert.equal(save.disabled, true);
  });
});
