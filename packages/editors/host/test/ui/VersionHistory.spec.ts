// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { Button } from "@jolly-pixel/ui";

// Import Internal Dependencies
import type { VersionHistory } from "#src/ui/VersionHistory.ts";
import "#src/ui/VersionHistory.ts";
import { versionEntries } from "#src/ui/versionEntries.ts";
import {
  assetTag,
  fakeTags
} from "../helpers/session/catalog.ts";
import {
  find,
  listen,
  mountElement,
  press,
  rows
} from "../helpers/ui/elements.ts";

async function mount(): Promise<VersionHistory> {
  const { catalog, tags } = fakeTags();
  assert.deepEqual(versionEntries(tags).map((entry) => entry.name), [null]);
  catalog.stored = [
    assetTag("v1", 2),
    {
      ...assetTag("v2", 5),
      message: "before lighting"
    },
    assetTag("restore/4", 4)
  ];
  await tags.load();

  return mountElement("jolly-editor-version-history", {
    entries: versionEntries(tags),
    canSave: true
  });
}

function openNatively(
  popover: HTMLElement
): void {
  for (const type of ["beforetoggle", "toggle"]) {
    popover.dispatchEvent(Object.assign(new Event(type), { newState: "open" }));
  }
}

describe("VersionHistory", () => {
  afterEach(() => document.body.replaceChildren());

  test("lists the current version, then tags and restore points, and counts the tags", async() => {
    const element = await mount();

    assert.equal(find(element, ".count").textContent, "2");
    assert.deepEqual(
      rows(element).map((row) => [
        row.dataset.version,
        row.querySelector(".label")?.textContent,
        row.getAttribute("aria-current"),
        row.classList.contains("restore-point")
      ]),
      [
        ["", "Current", "true", false],
        ["v2", "v2", null, false],
        ["v1", "v1", null, false],
        ["restore/4", "Before restore", null, true]
      ]
    );
    assert.match(rows(element)[1].textContent ?? "", / · before lighting/);
  });

  test("emits the picked version, never the one shown, and saves while the role may tag", async() => {
    const element = await mount();
    const events = listen(element, "jolly-change", "jolly-save");
    const save = find<Button>(element, "#save-version");

    rows(element)[0].click();
    rows(element)[2].click();
    save.click();
    assert.deepEqual(events, [["jolly-change", "v1"], ["jolly-save"]]);

    element.canSave = false;
    await element.updateComplete;
    assert.equal(save.disabled, true);
  });

  test("arrows move between the versions and stop at the ends", async() => {
    const element = await mount();
    const [first, second, , last] = rows(element);

    for (const [from, to] of [[first, second], [last, last]]) {
      press(from, "ArrowDown");
      assert.equal(element.shadowRoot?.activeElement, to);
    }
  });

  test("focuses the version shown when its button opens the list, not when a hover does", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const element = await mount();
    const popover = find(element, ".popover");
    const show = t.mock.fn(() => openNatively(popover));
    Object.assign(popover, { showPopover: show });

    find(element, ".trigger").dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }));
    t.mock.timers.tick(200);
    assert.equal(show.mock.callCount(), 1);
    assert.equal(element.shadowRoot?.activeElement, null);

    openNatively(find(await mount(), ".popover"));
    const reopened = document.body.lastElementChild;
    assert.ok(reopened);
    assert.equal(reopened.shadowRoot?.activeElement, rows(reopened)[0]);
  });
});
