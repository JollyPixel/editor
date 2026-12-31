// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  AccountsRoster,
  type RosterEntry
} from "@jolly-pixel/accounts";
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import { UsersPane } from "../../../src/shell/users/UsersPane.ts";
import {
  answerConfirm,
  mount,
  settle
} from "../../helpers/elements.ts";

type AccountsRoom = ConstructorParameters<typeof AccountsRoster>[0];
type AccountsRequest = Parameters<AccountsRoom["send"]>[0];
type AccountsMessage = Parameters<Parameters<AccountsRoom["on"]>[1]>[0];

// CONSTANTS
const kOwner = entry("olga", "admin", true);
const kBob = entry("bob", "member");

function entry(
  username: string,
  role: string,
  owner = false
): RosterEntry {
  return {
    id: username,
    username,
    role,
    owner,
    online: true
  };
}

async function usersPane() {
  const room = new FakeRoom<AccountsRequest, AccountsMessage>({
    id: "accounts",
    role: "admin"
  });
  const roster = new AccountsRoster(room as unknown as AccountsRoom, {
    confirm: async() => null
  });
  room.receive({
    type: "accounts:roster",
    roles: ["admin", "member"],
    accounts: [kOwner, kBob],
    requests: [{
      id: "dave",
      username: "dave"
    }]
  });
  const pane = await mount(Object.assign(new UsersPane(), {
    self: kOwner,
    roster
  }));

  return {
    ...pane,
    room,
    async choose(
      row: string,
      action: string
    ): Promise<void> {
      const tree = pane.find("jolly-tree");
      const nodes: { id: string; label: string; children?: { id: string; label: string; }[]; }[] =
        Reflect.get(tree, "nodes");
      const node = nodes.flatMap(({ children }) => children ?? []).find(({ label }) => label === row);
      assert.ok(node, row);
      tree.dispatchEvent(new CustomEvent("jolly-context-request", {
        detail: {
          id: node.id,
          x: 0,
          y: 0,
          row: null
        }
      }));
      pane.find("jolly-context-menu").dispatchEvent(new CustomEvent("jolly-context-action", {
        detail: { id: action }
      }));
      await settle(pane.element);
    }
  };
}

describe("UsersPane", () => {
  for (const [row, action, heading, type] of [
    ["bob", "remove", "Remove \"bob\" from this project?", "accounts:remove"],
    ["bob", "transfer-ownership", "Make \"bob\" the owner?", "accounts:transfer-ownership"],
    ["bob", "delete-account", "Delete the account \"bob\"?", "accounts:delete"],
    ["dave", "deny", "Deny \"dave\"?", "accounts:deny"]
  ]) {
    test(`${action} asks first, and does nothing once declined`, async() => {
      using pane = await usersPane();

      await pane.choose(row, action);
      assert.equal(await answerConfirm("cancel"), heading);
      assert.deepEqual(pane.room.sent, []);

      await pane.choose(row, action);
      await answerConfirm("confirm");
      assert.partialDeepStrictEqual(pane.room.sent, [{ type, username: row }]);
    });
  }

  test("reports nothing once the password is declined", async() => {
    using pane = await usersPane();
    const errors: string[] = [];
    pane.element.addEventListener("studio-error", ({ detail }) => errors.push(detail.message));

    await pane.choose("bob", "role:admin");
    const [{ requestId }] = pane.room.sent;
    pane.room.receive({
      type: "accounts:rejected",
      requestId,
      reason: "this change needs your password again",
      code: "confirmation-required"
    });
    await settle(pane.element);

    assert.deepEqual(errors, []);
    assert.equal(pane.room.sent.length, 1);
  });

  test("changes a role or approves a request at once, and reports a refusal", async() => {
    using pane = await usersPane();
    const errors: string[] = [];
    pane.element.addEventListener("studio-error", ({ detail }) => errors.push(detail.message));

    await pane.choose("bob", "role:admin");
    await pane.choose("dave", "role:member");
    assert.partialDeepStrictEqual(pane.room.sent, [
      { type: "accounts:assign-role", username: "bob", role: "admin" },
      { type: "accounts:approve", username: "dave", role: "member" }
    ]);

    const [{ requestId }] = pane.room.sent;
    pane.room.receive({
      type: "accounts:rejected",
      requestId,
      reason: "not allowed"
    });
    await settle(pane.element);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /not allowed/);
  });
});
