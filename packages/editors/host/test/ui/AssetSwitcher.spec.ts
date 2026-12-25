// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { AssetSwitcher } from "#src/ui/AssetSwitcher.ts";
import "#src/ui/AssetSwitcher.ts";
import { assetChoices } from "#src/ui/assetChoices.ts";
import { record } from "../helpers/rooms.ts";
import {
  find,
  fire,
  listen,
  mountElement,
  press,
  rows
} from "../helpers/ui/elements.ts";

function mount(): Promise<AssetSwitcher> {
  return mountElement("jolly-editor-asset-switcher", {
    choices: assetChoices([
      record("forest", "voxelmap"),
      {
        ...record("cave", "voxelmap"),
        path: "maps/cave.voxelmap.json"
      },
      {
        ...record("grotto", "voxelmap"),
        path: "maps/caves/grotto.voxelmap.json"
      }
    ]),
    current: "cave"
  });
}

describe("AssetSwitcher", () => {
  afterEach(() => document.body.replaceChildren());

  test("shows folders and names without extension, marks the current asset and opens another", async() => {
    const element = await mount();
    const events = listen(element, "jolly-change");

    assert.equal(find(element, ".trigger .directory").textContent, "maps/");
    assert.equal(find(element, ".trigger .name").textContent, "cave");
    assert.deepEqual(
      rows(element).map((row) => [
        row.dataset.id,
        ...Array.from(row.children, (part) => part.textContent),
        row.getAttribute("aria-current")
      ]),
      [
        ["forest", "forest", "", null],
        ["cave", "cave", "maps/", "true"],
        ["grotto", "grotto", "maps/caves/", null]
      ]
    );

    rows(element)[1].click();
    rows(element)[2].click();
    assert.deepEqual(events, [["jolly-change", "grotto"]]);
  });

  test("filters on the folder and name searched, and Enter opens the first match", async() => {
    const element = await mount();
    const events = listen(element, "jolly-change");
    const search = find(element, "jolly-search");

    for (const [value, expected] of [
      ["", ["forest", "cave", "grotto"]],
      ["desert", []],
      ["CAVES/", ["grotto"]]
    ] as const) {
      fire(search, "jolly-input", { value });
      await element.updateComplete;

      assert.deepEqual(rows(element).map((row) => row.dataset.id), expected, value);
      assert.equal(element.shadowRoot?.querySelector(".empty") === null, expected.length > 0);
    }
    fire(search, "jolly-change", { value: "cave" });
    press(search, "Enter");

    assert.deepEqual(events, [["jolly-change", "grotto"]]);
  });

  test("arrows walk from the search box down the rows and back up", async() => {
    const element = await mount();
    const search = find(element, "jolly-search");
    const [first, second] = rows(element);

    for (const [from, key, to] of [
      [search, "ArrowDown", first],
      [first, "ArrowDown", second],
      [first, "ArrowUp", search]
    ] as const) {
      press(from, key);
      assert.equal(element.shadowRoot?.activeElement, to);
    }
  });
});
