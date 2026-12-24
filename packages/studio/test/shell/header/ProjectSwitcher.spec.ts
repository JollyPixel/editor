// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { HostedProject } from "../../../src/projects/HostedProject.ts";
import { ProjectsClient } from "../../../src/projects/ProjectsClient.ts";
import { ProjectSwitcher } from "../../../src/shell/header/ProjectSwitcher.ts";
import { mount } from "../../helpers/elements.ts";

async function projectMenu(
  others: () => Promise<unknown[]>
): Promise<unknown[]> {
  using switcher = await mount(Object.assign(new ProjectSwitcher(), {
    project: {
      slug: "castle",
      server: ProjectsClient.at("http://localhost/"),
      others
    } as unknown as HostedProject
  }));
  assert.equal(switcher.text(".slug"), "castle");
  await switcher.click("jolly-button");
  const items: ("separator" | Record<string, unknown>)[] =
    Reflect.get(switcher.find("jolly-context-menu"), "items");

  return items.map((item) => (
    item === "separator" ? item : [item.id, item.label, item.disabled ?? false]
  ));
}

describe("ProjectSwitcher", () => {
  test("lists the other projects, those that cannot open disabled", async() => {
    const project = {
      slug: "forest",
      membership: {
        role: "member",
        status: "active"
      },
      unavailable: null
    };

    assert.deepEqual(await projectMenu(async() => [
      project,
      { ...project, slug: "swamp", membership: null }
    ]), [
      ["http://localhost/projects/", "All projects", false],
      "separator",
      ["http://localhost/p/forest/", "forest", false],
      ["http://localhost/p/swamp/", "swamp", true]
    ]);
    assert.equal((await projectMenu(async() => [])).length, 1);
  });

  test("says when the other projects could not be loaded", async() => {
    assert.deepEqual((await projectMenu(() => Promise.reject(new Error("offline")))).at(-1), [
      "unreachable",
      "Could not load the other projects",
      true
    ]);
  });
});
