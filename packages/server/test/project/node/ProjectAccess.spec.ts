// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { RightsTable } from "@jolly-pixel/network";

// Import Internal Dependencies
import {
  DEFAULT_ACCESS,
  ProjectAccess
} from "#src/project/node/ProjectAccess.ts";
import type { ProjectRight } from "#src/project/ProjectRights.ts";

// CONSTANTS
const kRoles = ["admin", "member", "reviewer", "spectator", "guest"];

function readAccess(
  access?: Record<string, unknown>
): ProjectAccess {
  return ProjectAccess.read({ version: 1, access }, "project.json");
}

describe("ProjectAccess.read", () => {
  test("applies the default roles and join mode to a project without an access section", () => {
    const access = readAccess();

    assert.equal(access.roles.defaultRole, "spectator");
    assert.deepEqual(Object.keys(access.rights), ["admin", "guest", "member", "spectator"]);
    assert.deepEqual([...access.roles], ["admin", "member", "spectator"]);
    assert.equal(access.join, "request");
    assert.equal(access.guests, false);
  });

  test("reads the join mode, the declared roles and their rule order", () => {
    const access = readAccess({
      join: "invite",
      defaultRole: "viewer",
      roles: {
        viewer: {
          "*.$join": "write",
          "*": "void"
        }
      }
    });

    assert.equal(access.join, "invite");
    assert.equal(access.roles.defaultRole, "viewer");
    assert.deepEqual(Object.keys(access.rights.viewer), ["*.$join", "*"]);
    assert.deepEqual([...access.roles], ["admin", "viewer"]);
  });

  test("grants each project right to the roles that name it, or by wildcard for share and export", () => {
    const access = readAccess({
      roles: {
        ...DEFAULT_ACCESS.roles,
        reviewer: {
          "studio.$settings": "read",
          "studio.$audit": "write",
          "studio.$share": "write",
          "studio.$export": "write",
          "*": "read"
        }
      }
    });

    for (const [right, roles] of [
      ["share", ["admin", "member", "reviewer"]],
      ["export", ["admin", "member", "reviewer"]],
      ["readSettings", ["admin", "reviewer"]],
      ["editSettings", ["admin"]],
      ["audit", ["admin", "reviewer"]],
      ["manageAccess", ["admin"]]
    ] satisfies [ProjectRight, string[]][]) {
      assert.deepEqual(
        kRoles.filter((role) => access.projectRights(role).allows(right)),
        roles,
        right
      );
    }
  });

  test("keeps guests out of the accounts room, read-only elsewhere", () => {
    const access = readAccess();
    const table = new RightsTable(access.rights, access.roles.defaultRole);

    for (const [key, right] of [
      ["accounts.$join", "void"],
      ["asset-catalog.$join", "write"],
      ["asset-catalog.create", "read"],
      ["asset-catalog-view.$join", "write"],
      ["voxelmap.$join", "write"],
      ["voxelmap.$presence", "write"],
      ["voxelmap.place", "read"]
    ]) {
      assert.equal(table.check("guest", key), right, key);
    }
  });

  test("tells the roles that write from those that only join and show their presence", () => {
    const access = readAccess({
      roles: {
        ...DEFAULT_ACCESS.roles,
        reviewer: {
          "voxelmap.$presence": "write",
          "agent-chat.*": "write",
          "*": "read"
        }
      }
    });

    assert.deepEqual(kRoles.filter((role) => access.writes(role)), ["admin", "member", "reviewer"]);
  });

  test("refuses a built-in role, a default role naming none and an unknown right", () => {
    const { roles } = DEFAULT_ACCESS;

    for (const [access, message] of [
      [{ roles: { ...roles, admin: { "*": "read" } } }, /built-in "admin" role/],
      [{ roles: { ...roles, guest: { "*": "read" } } }, /built-in "guest" role/],
      [{ roles, defaultRole: "editor" }, /names no role/],
      [{ roles, defaultRole: "admin" }, /names no role/],
      [{ roles: { spectator: { "*": "admin" } } }, /is invalid:/]
    ] as const) {
      assert.throws(() => readAccess(access), {
        name: "InvalidSettingsError",
        message
      });
    }
  });
});
