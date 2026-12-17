// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { ProjectsReply } from "@jolly-pixel/server";

// Import Internal Dependencies
import { HostedProject } from "../../src/projects/HostedProject.ts";

// CONSTANTS
const kServer = "http://localhost/jolly/";
const kListing = {
  unavailable: null,
  access: {
    join: "request",
    listed: false,
    description: ""
  }
} as const;
const kProjects: ProjectsReply = {
  account: {
    id: "alice",
    username: "Alice",
    owner: false
  },
  claimed: true,
  archives: [],
  removal: "unlist",
  projects: [
    {
      ...kListing,
      slug: "castle",
      membership: {
        status: "active",
        role: "member"
      }
    },
    {
      ...kListing,
      slug: "forest",
      membership: {
        status: "pending"
      }
    },
    {
      ...kListing,
      slug: "keep",
      membership: null
    }
  ]
};

function serverFetch(
  replies: Record<string, unknown>
): typeof globalThis.fetch {
  return async(input) => {
    const reply = replies[String(input)];

    return reply === undefined ?
      Response.json({ code: "not-found", message: "no route" }, { status: 404 }) :
      Response.json(reply);
  };
}

describe("HostedProject", () => {
  test("resolves the server's pages and the other projects the account joined", async() => {
    const fetch = serverFetch({
      [`${kServer}api/projects/`]: kProjects
    });

    const hosted = HostedProject.at(`${kServer}p/castle/?tab=home`, fetch);

    assert.ok(hosted !== null);
    assert.equal(hosted.slug, "castle");
    assert.equal(hosted.server.projectsPage.href, `${kServer}projects/`);
    assert.equal(hosted.server.projectPage("forest").href, `${kServer}p/forest/`);
    assert.deepEqual(
      (await hosted.others()).map((project) => project.slug),
      ["forest"]
    );
  });

  test("is null for a studio served outside a projects folder", () => {
    assert.equal(HostedProject.at(kServer), null);
    assert.equal(HostedProject.at(`${kServer}editors/voxel-map/`), null);
  });
});
