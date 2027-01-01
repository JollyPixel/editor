// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { AccessDraft } from "../../src/project/AccessDraft.ts";
import { roleSummaries } from "../../src/project/RoleSummary.ts";

// CONSTANTS
const kAccess = {
  defaultRole: "spectator",
  roles: {
    member: {
      "*": "write"
    },
    spectator: {
      "*": "read"
    }
  },
  join: "open",
  guests: false,
  listed: false,
  description: ""
} as const;

describe("AccessDraft", () => {
  const saved = AccessDraft.from(kAccess);

  test("adds a read-only role and refuses a built-in or taken name", () => {
    const draft = saved.addRole(" reviewer ");

    assert.deepEqual(draft.roles, ["member", "spectator", "reviewer"]);
    assert.equal(draft.rules("reviewer").match("voxelmap.place")?.rule.right, "read");
    assert.equal(draft.rules("reviewer").match("voxelmap.$join")?.rule.right, "write");
    for (const name of ["admin", "guest", "member", ""]) {
      assert.throws(() => draft.addRole(name), RangeError, name);
    }
  });

  test("takes guests without changing who may join", () => {
    const draft = saved.withGuests(true);

    assert.deepEqual(draft.toJSON(), { ...kAccess, guests: true });
    assert.equal(saved.guests, false);
  });

  test("refuses to delete the default role", () => {
    assert.throws(() => saved.deleteRole("spectator"), RangeError);
    assert.deepEqual(saved.deleteRole("member").roles, ["spectator"]);
  });

  test("renames a role in place and sends its saved name with the change", () => {
    const draft = saved.renameRole("spectator", " viewer ");

    assert.deepEqual(draft.roles, ["member", "viewer"]);
    assert.equal(draft.defaultRole, "viewer");
    assert.deepEqual(draft.rules("viewer").toJSON(), kAccess.roles.spectator);
    assert.deepEqual(draft.toChange().renamedRoles, { spectator: "viewer" });
    assert.deepEqual(draft.renameRole("viewer", "spectator").toChange().renamedRoles, {});
  });

  test("keeps every saved role name until the draft is saved", () => {
    const renamed = saved.renameRole("member", "editor");

    assert.throws(() => renamed.addRole("member"), RangeError);
    assert.throws(() => renamed.renameRole("spectator", "member"), RangeError);
    assert.throws(() => renamed.renameRole("editor", "spectator"), RangeError);
    assert.throws(() => saved.deleteRole("member").renameRole("spectator", "member"), RangeError);
  });

  test("tells the saved name of a role, and sends no rename for one the draft added", () => {
    const draft = saved
      .renameRole("member", "editor")
      .addRole("reviewer")
      .renameRole("reviewer", "critic");

    assert.deepEqual(
      draft.roles.map((role) => [role, draft.savedName(role)]),
      [["editor", "member"], ["spectator", "spectator"], ["critic", null]]
    );
    assert.deepEqual(draft.toChange().renamedRoles, { member: "editor" });
  });

  test("names a created role after the free \"new role\" slots, saved names included", () => {
    const renamed = AccessDraft.from({
      ...kAccess,
      roles: {
        ...kAccess.roles,
        "new role": {}
      }
    }).renameRole("new role", "reviewer");

    assert.equal(renamed.newRoleName(), "new role 2");
    assert.equal(renamed.addRole("new role 2").newRoleName(), "new role 3");
  });
});

describe("roleSummaries", () => {
  const draft = AccessDraft.from({
    ...kAccess,
    roles: {
      ...kAccess.roles,
      critic: {}
    }
  })
    .renameRole("member", "editor")
    .addRole("reviewer");
  const accounts = ["admin", "member", "member", "spectator"].map((role) => {
    return { role };
  });

  test("counts members under the saved name and blocks deleting a role in use", () => {
    assert.deepEqual(
      roleSummaries(draft, accounts).map(
        ({ name, heldAs, members, deleteBlocker }) => [name, heldAs, members, deleteBlocker]
      ),
      [
        ["admin", "admin", 1, "Built in"],
        ["guest", null, null, "Built in"],
        ["editor", "member", 2, "2 accounts hold this role"],
        ["spectator", "spectator", 1, "New accounts get this role"],
        ["critic", "critic", 0, null],
        ["reviewer", null, null, null]
      ]
    );
  });
});
