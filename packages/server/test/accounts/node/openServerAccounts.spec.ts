// Import Node.js Dependencies
import path from "node:path";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  openProjectRealm,
  openServerAccounts
} from "#src/accounts/node/openServerAccounts.ts";
import { recordingLogger } from "../../helpers/recordingLogger.ts";
import { TempFolder } from "../../helpers/tempFolder.ts";
import { voxelMapProject } from "../../helpers/voxelMapProject.ts";

// CONSTANTS
const kRoot = path.resolve("/studio");

describe("openServerAccounts", () => {
  test("opens a realm with the project's roles and join mode, unless the host overrides them", async() => {
    using accounts = await openServerAccounts(kRoot, { inMemory: true });
    const project = voxelMapProject(kRoot, "dist");

    const realm = openProjectRealm(accounts, project);
    const statuses: string[] = [];
    for (const username of ["Alice", "Bob"]) {
      const registration = await realm.register({
        username,
        password: "p".repeat(43)
      }, {
        address: "203.0.113.7",
        secure: false,
        headers: {}
      });
      statuses.push(registration.status);
    }

    assert.deepEqual([...realm.roles], ["admin", "member", "spectator"]);
    assert.deepEqual([realm.roles.defaultRole, realm.joinMode], ["spectator", "request"]);
    assert.deepEqual(statuses, ["active", "pending"]);

    const overridden = openProjectRealm(accounts, voxelMapProject(kRoot, "dist"), {
      defaultRole: "member",
      join: "invite"
    });

    assert.deepEqual([...overridden.roles], ["admin", "member", "spectator"]);
    assert.deepEqual([overridden.roles.defaultRole, overridden.joinMode], ["member", "invite"]);
  });

  test("warns that registration is open without a master password, or that it is short", async() => {
    await using folder = await TempFolder.create();
    const { logger, logs } = recordingLogger();

    for (const masterPassword of ["", "open sesame", "open sesames"]) {
      using _accounts = await openServerAccounts(folder.path, {
        masterPassword,
        logger
      });
    }
    using _inMemory = await openServerAccounts(kRoot, {
      inMemory: true,
      logger
    });

    assert.deepEqual(logs.map(({ level }) => level), ["warn", "warn"]);
    assert.match(logs[0].message, /JOLLY_MASTER_PASSWORD is not set/);
    assert.match(logs[1].message, /JOLLY_MASTER_PASSWORD is easy to guess: use 12 characters or more/);
  });

  test("names the session cookie after the server state folder", async() => {
    const names: string[] = [];
    for (const folder of ["a", "a", "b"]) {
      using accounts = await openServerAccounts(path.join(kRoot, folder), { inMemory: true });
      names.push(accounts.cookie.name);
    }

    assert.match(names[0], /^jolly_session_[0-9a-f]{12}$/);
    assert.equal(names[0], names[1]);
    assert.notEqual(names[0], names[2]);
  });
});
