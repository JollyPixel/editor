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
  type JollyChangeDetail
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import type { AssetSwitcher } from "#src/ui/AssetSwitcher.ts";
import "#src/ui/AssetSwitcher.ts";
import { assetChoices } from "#src/ui/assetChoices.ts";
import { record } from "../helpers/rooms.ts";

async function mount(): Promise<AssetSwitcher> {
  const element = document.createElement("jolly-editor-asset-switcher");
  element.choices = assetChoices([
    record("forest", "voxelmap"),
    {
      ...record("cave", "voxelmap"),
      path: "maps/cave.voxelmap.json"
    },
    {
      ...record("grotto", "voxelmap"),
      path: "maps/grotto.voxelmap.json"
    }
  ]);
  element.current = "cave";
  document.body.append(element);
  await element.updateComplete;

  return element;
}

function picks(
  element: AssetSwitcher
): string[] {
  const picked: string[] = [];
  element.addEventListener("jolly-change", (event) => {
    picked.push(readDetail<JollyChangeDetail<string>>(event)!.value);
  });

  return picked;
}

function rows(
  element: AssetSwitcher
): HTMLButtonElement[] {
  return [...element.shadowRoot!.querySelectorAll<HTMLButtonElement>(".row")];
}

function press(
  target: Element,
  key: string
): void {
  target.dispatchEvent(new KeyboardEvent("keydown", {
    key,
    bubbles: true,
    composed: true
  }));
}

async function search(
  element: AssetSwitcher,
  value: string
): Promise<void> {
  element.shadowRoot!.querySelector("jolly-search")!.dispatchEvent(
    new CustomEvent("jolly-input", { detail: { value } })
  );
  await element.updateComplete;
}

describe("AssetSwitcher", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  test("shows the current asset as its folder and name, and marks it in the list", async() => {
    const element = await mount();
    const trigger = element.shadowRoot!.querySelector(".trigger")!;

    assert.equal(trigger.querySelector(".directory")?.textContent, "maps/");
    assert.equal(trigger.querySelector(".name")?.textContent, "cave");
    assert.deepEqual(
      rows(element).map((row) => [row.dataset.id, row.getAttribute("aria-current")]),
      [["forest", null], ["cave", "true"], ["grotto", null]]
    );
  });

  test("opens the clicked asset and ignores the current one", async() => {
    const element = await mount();
    const picked = picks(element);

    rows(element)[1].click();
    rows(element)[2].click();

    assert.deepEqual(picked, ["grotto"]);
  });

  test("filters on the search and Enter opens the first match", async() => {
    const element = await mount();
    const picked = picks(element);

    await search(element, "grot");
    element.shadowRoot!.querySelector("jolly-search")!.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        bubbles: true,
        composed: true
      })
    );

    assert.deepEqual(rows(element).map((row) => row.dataset.id), ["grotto"]);
    assert.deepEqual(picked, ["grotto"]);
  });

  test("arrows walk from the search box down the rows and back up", async() => {
    const element = await mount();
    const root = element.shadowRoot!;
    const box = root.querySelector("jolly-search")!;

    press(box, "ArrowDown");
    const first = root.activeElement;
    press(rows(element)[0], "ArrowDown");
    const second = root.activeElement;
    press(rows(element)[0], "ArrowUp");

    assert.equal(first, rows(element)[0]);
    assert.equal(second, rows(element)[1]);
    assert.equal(root.activeElement, box);
  });

  test("says so when no asset matches", async() => {
    const element = await mount();

    await search(element, "desert");

    assert.equal(rows(element).length, 0);
    assert.equal(element.shadowRoot!.querySelector(".empty")?.textContent, "No asset matches.");
  });

  test("keeps the search box's own change event inside", async() => {
    const element = await mount();
    const picked = picks(element);

    element.shadowRoot!.querySelector("jolly-search")!.dispatchEvent(
      new CustomEvent("jolly-change", {
        detail: { value: "cave" },
        bubbles: true,
        composed: true
      })
    );

    assert.deepEqual(picked, []);
  });
});
