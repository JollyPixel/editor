// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { AssetRecordData } from "@jolly-pixel/asset";

// Import Internal Dependencies
import {
  ProjectReadme,
  type ProjectReadmeOptions
} from "../../../src/shell/home/ProjectReadme.ts";
import {
  kindEntry,
  kindSet,
  record
} from "../../helpers/assets.ts";
import { FakeTreeCatalog } from "../../helpers/assetTree.ts";
import { mount } from "../../helpers/elements.ts";

// CONSTANTS
const kReadme = record("readme", "text", "README.md");
const kMap = record("map-1", "voxelmap", "maps/first map.voxelmap.json");
const kKinds = [kindEntry("text", "Text", [".md"])];

Object.defineProperty(HTMLElement.prototype, "part", {
  configurable: true,
  get(this: HTMLElement) {
    return { add: (name: string) => this.setAttribute("part", name) };
  }
});

class ReadableCatalog extends FakeTreeCatalog {
  override async read(): Promise<Uint8Array> {
    if (this.failure !== null) {
      throw new Error(this.failure);
    }

    return new TextEncoder().encode("# Castle");
  }
}

async function readme(
  records: AssetRecordData[],
  options: { editors?: Record<string, string[]>; failure?: string; } = {}
) {
  const { editors = { script: ["text"] }, failure = null } = options;
  const catalog = new ReadableCatalog(records);
  catalog.failure = failure;
  const mounted = await mount(Object.assign(new ProjectReadme(), {
    options: {
      catalog,
      kinds: kindSet(kKinds, editors)
    } as unknown as ProjectReadmeOptions
  }));
  const events: string[] = [];
  mounted.element.addEventListener("asset-open", ({ detail }) => events.push(detail.assetId));
  mounted.element.addEventListener("studio-error", ({ detail }) => events.push(detail.message));

  return {
    ...mounted,
    catalog,
    events
  };
}

describe("ProjectReadme", () => {
  test("creates the missing README and opens it, or reports why it could not", async() => {
    using page = await readme([]);

    await page.click(".empty jolly-button");
    page.catalog.failure = "disk full";
    await page.click(".empty jolly-button");

    assert.deepEqual(page.events, ["created-1", "Could not create README.md: disk full"]);
  });

  test("offers nothing to create or edit without an editor for it", async(t) => {
    using missing = await readme([], { editors: {} });
    using shown = await readme([kReadme], { editors: {} });

    await t.waitFor(() => shown.find("jolly-markdown"));
    assert.equal(missing.all(".empty jolly-button").length, 0);
    assert.equal(shown.all("[icon=pencil], [icon=pop-out]").length, 0);
  });

  test("shows the README, and opens the project assets its links name", async(t) => {
    using page = await readme([kReadme, kMap]);
    await t.waitFor(() => page.find("jolly-markdown"));
    const markdown = page.find("jolly-markdown");
    assert.equal(Reflect.get(markdown, "markdown"), "# Castle");

    const followed = [
      "./maps/first%20map.voxelmap.json#spawn",
      "maps/missing.json",
      "https://castle.dev/"
    ].map((href) => {
      const link = document.createElement("a");
      link.setAttribute("href", href);
      markdown.append(link);
      const click = new Event("click", {
        bubbles: true,
        cancelable: true
      });
      link.dispatchEvent(click);

      return click.defaultPrevented;
    });
    await page.click("[icon=pop-out]");

    assert.deepEqual(followed, [true, true, false]);
    assert.deepEqual(page.events, ["map-1", "readme"]);
  });

  test("says why the README could not be read, and forgets it once deleted", async(t) => {
    using page = await readme([kReadme], { failure: "not found" });
    await t.waitFor(() => assert.equal(
      page.text("jolly-message"),
      "Could not read README.md: not found"
    ));

    page.catalog.byId.clear();
    page.catalog.change();
    await page.element.updateComplete;
    assert.match(page.text(".empty"), /Add a README.md/);
  });
});
