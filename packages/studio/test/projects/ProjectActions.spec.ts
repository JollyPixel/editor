// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { ArchivedProjectSummary } from "@jolly-pixel/server";

// Import Internal Dependencies
import { ProjectActions } from "../../src/projects/page/ProjectActions.ts";
import type { ProjectNameRequest } from "../../src/projects/page/ProjectNameDialog.ts";
import { ProjectsClient } from "../../src/projects/ProjectsClient.ts";

// CONSTANTS
const kCastle: ArchivedProjectSummary = {
  id: "00000000-0000-4000-8000-000000000000",
  slug: "castle",
  archivedAt: "2026-12-17T00:00:00.000Z",
  expiresAt: null
};

describe("ProjectActions.restoreArchived", () => {
  test("restores under the archived name when it is free, then reloads", async(t) => {
    const { actions, calls, requests } = harness(t, ["forest"]);

    await actions.restoreArchived(kCastle);

    assert.deepEqual(calls, [`restore ${kCastle.id} castle`, "reload"]);
    assert.deepEqual(requests, []);
  });

  test("asks for another name when a project took it", async(t) => {
    const { actions, calls, requests } = harness(t, ["castle"]);

    await actions.restoreArchived(kCastle);
    assert.deepEqual(calls, []);
    assert.deepEqual(requests[0].taken, ["castle"]);

    await requests[0].submit("keep");
    assert.deepEqual(calls, [`restore ${kCastle.id} keep`, "reload"]);
  });
});

interface ActionsHarness {
  actions: ProjectActions;
  calls: string[];
  requests: ProjectNameRequest[];
}

function harness(
  t: test.TestContext,
  taken: string[]
): ActionsHarness {
  const calls: string[] = [];
  const requests: ProjectNameRequest[] = [];
  const client = ProjectsClient.at(new URL("http://localhost/"));
  t.mock.method(client, "restoreArchived", async(id: string, slug: string) => {
    calls.push(`restore ${id} ${slug}`);
  });

  return {
    actions: new ProjectActions(client, {
      taken: () => taken,
      askName: async(request) => {
        requests.push(request);
      },
      attempt: (action) => action(),
      reload: async() => {
        calls.push("reload");
      }
    }),
    calls,
    requests
  };
}
