// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type {
  ProjectSettingsReply,
  SettingsSectionBody,
  SettingsSectionName
} from "@jolly-pixel/server";
import { DEFAULT_ACCESS } from "@jolly-pixel/server/node";

// Import Internal Dependencies
import { KindOptionsDraft } from "../../src/project/KindOptionsDraft.ts";
import type { ProjectSettingsClient } from "../../src/project/ProjectSettingsClient.ts";
import {
  serveBackend,
  signIn
} from "../helpers/studioBackend.ts";

// CONSTANTS
const kVoxelMap = "@jolly-pixel/asset.voxel-map";

async function update<TName extends SettingsSectionName>(
  client: ProjectSettingsClient,
  section: TName,
  body: SettingsSectionBody<TName>,
  revision?: string
): Promise<ProjectSettingsReply> {
  return client.replace({
    revision: revision ?? (await client.read()).revision,
    sections: {
      [section]: body
    }
  });
}

function refusal(
  status: number
) {
  return {
    name: "ApiRequestError",
    status
  };
}

describe("/api/project/settings", () => {
  test("shows the access section to admins and nothing to a role without studio.$settings", async() => {
    await using backend = await serveBackend();
    const { project: admin } = await signIn(backend, "Alice");
    const { project: member } = await signIn(backend, "Bob");
    const rights = {
      share: true,
      export: true,
      readSettings: true,
      editSettings: true,
      audit: true,
      manageAccess: true
    };

    const settings = await admin.read();

    assert.deepEqual((await admin.rights()).toJSON(), rights);
    assert.equal(settings.name, "project");
    assert.deepEqual(settings.access, {
      ...DEFAULT_ACCESS,
      join: "open"
    });
    assert.deepEqual((await member.rights()).toJSON(), {
      ...rights,
      readSettings: false,
      editSettings: false,
      audit: false,
      manageAccess: false
    });
    await assert.rejects(member.read(), refusal(403));
  });

  test("lets a role naming studio.$settings edit the kinds but never the access section", async() => {
    await using backend = await serveBackend();
    const { project: admin } = await signIn(backend, "Alice");
    const { access } = await admin.read();
    assert.ok(access !== undefined);
    await update(admin, "access", {
      access: {
        ...access,
        roles: {
          ...access.roles,
          member: {
            "studio.$settings": "write",
            "*": "write"
          }
        }
      },
      renamedRoles: {}
    });
    const { project: member } = await signIn(backend, "Bob");
    const options = { voxelmap: { chunkSize: 8 } };

    const replaced = await update(member, "kinds", {
      ...KindOptionsDraft.from((await member.read()).kinds).toJSON(),
      [kVoxelMap]: options
    });

    assert.equal(replaced.access, undefined);
    assert.deepEqual(replaced.kinds.find(({ name }) => name === kVoxelMap)?.options, options);
    await assert.rejects(update(member, "access", {
      access,
      renamedRoles: {}
    }, replaced.revision), refusal(403));
  });

  test("shows the shared sections to every account but lets only studio.$settings edit them", async() => {
    await using backend = await serveBackend();
    const { project: admin } = await signIn(backend, "Alice");
    const { project: member } = await signIn(backend, "Bob");
    const initial = await member.sections();
    const links = ["https://x.com/castle"];

    assert.deepEqual(
      [initial.game, initial.links, initial.kindFilter.hidden],
      [{ start: null }, [], ["blockset", "pixelart", "text", "voxelanimation"]]
    );
    await update(admin, "kindFilter", { hidden: ["voxelmodel"] });
    await update(admin, "game", { start: "arena" });
    const { revision } = await update(admin, "links", links);

    await assert.rejects(update(member, "kindFilter", { hidden: [] }, revision), refusal(403));
    await assert.rejects(update(member, "game", { start: null }, revision), refusal(403));
    await assert.rejects(update(member, "links", [], revision), refusal(403));
    await assert.rejects(update(admin, "kindFilter", { hidden: ["unknown"] }), refusal(400));
    await assert.rejects(update(admin, "links", ["data:text/html,castle"]), refusal(400));
    const shown = await member.sections();
    assert.deepEqual(
      [shown.game, shown.links, shown.kindFilter.hidden],
      [{ start: "arena" }, links, ["voxelmodel"]]
    );
  });

  test("refuses a stale batch, invalid kind options and dropping a role an account holds", async() => {
    await using backend = await serveBackend();
    const { project: admin } = await signIn(backend, "Alice");
    await signIn(backend, "Bob");
    const { access, kinds, revision } = await admin.read();
    assert.ok(access !== undefined);
    await update(admin, "game", { start: "arena" });

    await assert.rejects(update(admin, "game", { start: null }, revision), {
      ...refusal(409),
      code: "stale-settings"
    });
    await assert.rejects(update(admin, "kinds", {
      ...KindOptionsDraft.from(kinds).toJSON(),
      [kVoxelMap]: { voxelmap: { chunkSize: 0 } }
    }), refusal(400));
    await assert.rejects(update(admin, "access", {
      access: {
        ...access,
        roles: {
          spectator: access.roles.spectator
        },
        defaultRole: "spectator"
      },
      renamedRoles: {}
    }), refusal(409));
  });
});
