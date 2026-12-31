// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { FileDownload } from "../../src/browser/FileDownload.ts";
import { ProjectActions } from "../../src/projects/page/ProjectActions.ts";
import { archivedDetail } from "../../src/projects/page/archivedDetail.ts";
import type { ProjectNameRequest } from "../../src/projects/page/ProjectNameDialog.ts";
import { ProjectsClient } from "../../src/projects/ProjectsClient.ts";
import { answerConfirm } from "../helpers/elements.ts";

// CONSTANTS
const kCastle = {
  id: "00000000-0000-4000-8000-000000000000",
  slug: "castle",
  archivedAt: "2026-12-17T12:00:00.000Z",
  expiresAt: null
};

function harness(
  taken: string[]
) {
  const calls: string[] = [];
  const requests: ProjectNameRequest[] = [];
  const client = ProjectsClient.at("http://localhost/", {
    fetch: async(url, init) => {
      calls.push(`${init?.method} ${new URL(String(url)).pathname} ${init?.body}`);

      return new Response(init?.method === "GET" ? "zip" : null, {
        status: init?.method === "GET" ? 200 : 204
      });
    }
  });

  return {
    calls,
    requests,
    actions: new ProjectActions(client, {
      taken: () => taken,
      askName: async(request) => {
        requests.push(request);
      },
      attempt: (action) => action(),
      reload: async() => {
        calls.push("reload");
      }
    })
  };
}

describe("ProjectActions", () => {
  test("restores under the archived name when it is free, then reloads", async() => {
    const { actions, calls, requests } = harness(["forest"]);

    await actions.restoreArchived(kCastle);

    assert.deepEqual(calls, [
      `POST /api/projects/archives/${kCastle.id}/restore {"slug":"castle"}`,
      "reload"
    ]);
    assert.deepEqual(requests, []);
  });

  test("asks for another name when a project took it", async() => {
    const { actions, calls, requests } = harness(["castle"]);

    await actions.restoreArchived(kCastle);
    assert.deepEqual(calls, []);
    assert.deepEqual(requests[0].taken, ["castle"]);

    await requests[0].submit("keep");
    assert.deepEqual(calls, [
      `POST /api/projects/archives/${kCastle.id}/restore {"slug":"keep"}`,
      "reload"
    ]);
  });

  test("renames to a name no other project has", async() => {
    const { actions, calls, requests } = harness(["castle", "forest"]);

    await actions.rename("castle");
    assert.deepEqual(requests[0].taken, ["forest"]);

    await requests[0].submit("keep");
    assert.deepEqual(calls, ["POST /api/projects/castle/rename {\"slug\":\"keep\"}", "reload"]);
  });
});

describe("ProjectActions, once confirmed", () => {
  for (const [name, heading, request] of [
    ["archive", "Archive the project \"castle\"?", "POST /api/projects/castle/archive"],
    ["remove", "Delete the project \"castle\"?", "DELETE /api/projects/castle"],
    ["unlist", "Remove \"castle\" from the list?", "DELETE /api/projects/castle"],
    [
      "removeArchived",
      "Delete the archived project \"castle\"?",
      `DELETE /api/projects/archives/${kCastle.id}`
    ]
  ] as const) {
    test(`${name} changes the server then reloads, or does nothing`, async() => {
      const { actions, calls } = harness([]);
      function run(): Promise<void> {
        return name === "removeArchived" ?
          actions.removeArchived(kCastle) :
          actions[name]("castle");
      }

      const declined = run();
      assert.equal(await answerConfirm("cancel"), heading);
      await declined;
      assert.deepEqual(calls, []);

      const confirmed = run();
      await answerConfirm("confirm");
      await confirmed;
      assert.deepEqual(calls, [`${request} undefined`, "reload"]);
    });
  }

  test("downloads an archived project without reloading the page", async(t) => {
    const { actions, calls } = harness([]);
    const save = t.mock.method(FileDownload.prototype, "save", () => undefined);

    await actions.downloadArchived(kCastle);

    assert.deepEqual(calls, [`GET /api/projects/archives/${kCastle.id}/download undefined`]);
    assert.equal(save.mock.callCount(), 1);
  });
});

describe("archivedDetail", () => {
  test("tells an archived project from a deleted one and when that one goes", () => {
    assert.equal(archivedDetail(kCastle), "Archived Dec 17, 2026");
    assert.equal(
      archivedDetail({ ...kCastle, expiresAt: "2027-01-16T12:00:00.000Z" }),
      "Deleted, kept until Jan 16, 2027"
    );
  });
});
