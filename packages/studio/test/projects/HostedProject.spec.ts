// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type {
  ProjectsReply,
  ProjectSummary
} from "@jolly-pixel/server";

// Import Internal Dependencies
import { HostedProject } from "../../src/projects/HostedProject.ts";

// CONSTANTS
const kServer = "http://localhost/jolly/";

function project(
  slug: string,
  membership: ProjectSummary["membership"]
): ProjectSummary {
  return {
    slug,
    membership,
    unavailable: null,
    access: {
      join: "request",
      guests: false,
      listed: false,
      description: ""
    }
  };
}

describe("HostedProject", () => {
  test("resolves the server's pages and the other projects the account joined", async() => {
    const reply: ProjectsReply = {
      account: {
        id: "alice",
        username: "Alice",
        owner: false
      },
      claimed: true,
      archives: [],
      removal: "unlist",
      projects: [
        project("castle", { status: "active", role: "member" }),
        project("forest", { status: "pending" }),
        project("keep", null)
      ]
    };
    const requested: string[] = [];

    const hosted = HostedProject.at(`${kServer}p/castle/?tab=home`, async(input) => {
      requested.push(String(input));

      return Response.json(reply);
    });

    assert.ok(hosted !== null);
    assert.equal(hosted.slug, "castle");
    assert.equal(hosted.server.projectsPage.href, `${kServer}projects/`);
    assert.equal(hosted.server.projectPage("forest").href, `${kServer}p/forest/`);
    assert.deepEqual((await hosted.others()).map(({ slug }) => slug), ["forest"]);
    assert.deepEqual(requested, [`${kServer}api/projects/`]);
  });

  test("is null for a studio served outside a projects folder", () => {
    assert.equal(HostedProject.at(kServer), null);
    assert.equal(HostedProject.at(`${kServer}editors/voxel-map/`), null);
  });
});
