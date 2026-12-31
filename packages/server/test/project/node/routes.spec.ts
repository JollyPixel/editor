// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  PROJECT_URL_PATH,
  projectReplySchema,
  projectSettingsReplySchema
} from "#src/project/api.ts";
import {
  assertFailure,
  sendJson
} from "../../helpers/requests.ts";
import { serveBackend } from "../../helpers/serverBackend.ts";

describe("project routes", () => {
  test("tell each account its rights", async() => {
    await using server = await serveBackend();
    const url = new URL(PROJECT_URL_PATH, server.url);

    for (const [username, manages] of [["Alice", true], ["Bob", false]] as const) {
      const account = await server.signedIn(username);
      const rights = projectReplySchema.parse(await (await account.fetch(url)).json());

      assert.deepEqual(rights, {
        share: true,
        export: true,
        readSettings: manages,
        editSettings: manages,
        audit: manages,
        manageAccess: manages
      });
    }
  });

  test("refuse to remove the role the server gives new accounts", async() => {
    await using server = await serveBackend();
    const alice = await server.signedIn();
    const url = new URL(`${PROJECT_URL_PATH}settings`, server.url);
    const reply = projectSettingsReplySchema.parse(await (await alice.fetch(url)).json());
    const access = reply.access ?? assert.fail("an admin reads the access rules");
    const { spectator } = access.roles;

    const response = await sendJson(alice.confirmed, url, {
      revision: reply.revision,
      sections: {
        access: {
          access: {
            ...access,
            roles: { spectator }
          },
          renamedRoles: {}
        }
      }
    }, { method: "PUT" });

    await assertFailure(response, 409, "role-in-use");
  });
});
