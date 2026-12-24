// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type {
  ProjectsReply,
  ProjectSummary
} from "@jolly-pixel/server";

// Import Internal Dependencies
import { ProjectsPage } from "../../src/projects/page/ProjectsPage.ts";
import {
  answerConfirm,
  mount,
  readText,
  settle
} from "../helpers/elements.ts";

// CONSTANTS
const kCastle: ProjectSummary = {
  slug: "castle",
  access: null,
  membership: {
    status: "active",
    role: "admin"
  },
  unavailable: null
};
const kForest: ProjectSummary = {
  ...kCastle,
  slug: "forest",
  access: {
    join: "request",
    listed: true,
    description: "A shared forest"
  },
  membership: null
};

async function projectsPage(
  t: TestContext,
  reply: Partial<ProjectsReply>
) {
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", async(url: URL | string, init?: RequestInit) => {
    calls.push(`${init?.method ?? "GET"} ${new URL(String(url)).pathname}`);

    return Response.json({
      account: null,
      claimed: true,
      projects: [],
      archives: [],
      removal: "archive",
      ...reply
    });
  });
  const page = await mount(new ProjectsPage());
  await t.waitFor(() => page.find("header"));

  return { ...page, calls };
}

describe("ProjectsPage", () => {
  test("asks for an owner on a server that has none", async(t) => {
    using page = await projectsPage(t, { claimed: false });

    assert.match(page.text("main"), /This server has no owner yet.*Create the owner account/);
  });

  test("shows a visitor the listed projects only, with a way to join", async(t) => {
    using page = await projectsPage(t, { projects: [kForest] });

    assert.match(page.text("[data-project=forest]"), /forest A shared forest/);
    assert.equal(page.all("[data-project] .more").length, 0);
    assert.deepEqual(page.all("header jolly-button").map(readText), ["Sign in"]);
  });

  test("lets the owner open and archive a project, but not open an unavailable one", async(t) => {
    using page = await projectsPage(t, {
      account: {
        id: "olga",
        username: "olga",
        owner: true
      },
      projects: [
        kCastle,
        { ...kCastle, slug: "copy", unavailable: "has the same id as the project \"castle\"" }
      ]
    });
    assert.match(page.text("header"), /olga Server owner/);
    assert.match(page.text("[data-project=castle]"), /Open/);
    assert.match(page.text("[data-project=copy]"), /has the same id/);
    assert.equal(page.all("[data-project=copy] [variant=accent]").length, 0);

    await page.click("[data-project=castle] .more");
    page.find("jolly-context-menu").dispatchEvent(new CustomEvent("jolly-context-action", {
      detail: { id: "archive" }
    }));
    await answerConfirm("confirm");
    await settle(page.element);

    assert.equal(page.calls[1], "POST /api/projects/castle/archive");
  });
});
