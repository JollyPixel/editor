// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { RosterEntry } from "@jolly-pixel/accounts";
import type { ContextMenuEntry } from "@jolly-pixel/ui";

// Import Internal Dependencies
import {
  parseRoleAction,
  UsersTreeModel,
  type UsersMenuTarget,
  type UsersTreeNode
} from "../../src/accounts/UsersTreeModel.ts";
import type { ChatAgent } from "../../src/golem/StudioAgentChat.ts";

// CONSTANTS
const kAlice = entry("alice", "admin");
const kBob = entry("bob", "spectator", {
  avatar: "/api/accounts/b/avatar?v=0123456789abcdef",
  online: false
});
const kCarol = entry("carol", "spectator");
const kOwner = entry("olga", "admin", {
  owner: true,
  online: false
});
const kRequest = {
  id: "dave",
  username: "dave"
};

function entry(
  username: string,
  role: string,
  fields: Partial<RosterEntry> = {}
): RosterEntry {
  return {
    id: username,
    username,
    role,
    owner: false,
    online: true,
    ...fields
  };
}

function agent(
  username: string,
  ownerId: string,
  activity: ChatAgent["activity"] = null
): ChatAgent {
  return {
    clientId: `${username}-client`,
    tokenId: username,
    ownerId,
    ownerName: null,
    controls: null,
    username,
    avatar: null,
    color: "#123456",
    activity,
    bridge: null
  };
}

function usersModel(
  viewer: RosterEntry,
  agents: ChatAgent[] = []
): UsersTreeModel {
  return new UsersTreeModel({
    roles: ["admin", "member", "spectator"],
    entries: [kOwner, kAlice, kBob, kCarol],
    requests: [kRequest],
    selfId: viewer.id,
    agents,
    guests: []
  });
}

function rows(
  nodes: readonly UsersTreeNode[] = []
): unknown[] {
  return nodes.map(({ label, detail }) => [label, detail]);
}

function ids(
  entries: readonly ContextMenuEntry[] = []
): string[] {
  return entries.flatMap((item) => (
    item === "separator" ? [] : [item.disabled ? `(${item.id})` : item.id]
  ));
}

function submenu(
  model: UsersTreeModel,
  target: UsersMenuTarget
): string[] {
  const [first] = model.menu(target);

  return first === "separator" ? [] : ids(first.items);
}

describe("UsersTreeModel", () => {
  test("gathers the guests in a last group, with no role action", () => {
    const model = new UsersTreeModel({
      roles: ["admin"],
      entries: [kAlice],
      requests: [],
      selfId: kAlice.id,
      agents: [],
      guests: ["Guest2", "Guest1"].map((displayName) => {
        return {
          clientId: displayName,
          peerId: displayName,
          displayName,
          color: "#123456",
          visitor: true
        };
      })
    });

    const group = model.nodes.at(-1);
    assert.deepEqual(rows(model.nodes), [["Admin", "1/1"], ["Guests", "2"]]);
    assert.deepEqual(group?.children?.map(({ label }) => label), ["Guest1", "Guest2"]);
    const target = model.target("guest:Guest1");
    assert.ok(target);
    assert.deepEqual(model.menu(target), []);
  });

  test("lists access requests, then the accounts under every role with an online count", () => {
    const { nodes } = usersModel(kAlice);

    assert.deepEqual(rows(nodes), [
      ["Access requests", "1"],
      ["Admin", "1/2"],
      ["Member", "0/0"],
      ["Spectator", "1/2"]
    ]);
    assert.deepEqual(
      nodes.map((node) => node.children?.map((child) => child.label)),
      [["dave"], ["olga", "alice"], [], ["bob", "carol"]]
    );
    assert.deepEqual(UsersTreeModel.EMPTY.nodes, []);
  });

  test("draws each user's avatar with its presence, and crowns the owner", () => {
    const [, admin, , spectator] = usersModel(kAlice).nodes;
    const [owner, alice] = admin.children ?? [];

    assert.deepEqual(alice.avatar, {
      peerId: "alice",
      image: undefined,
      presence: "online"
    });
    assert.deepEqual(spectator.children?.[0].avatar, {
      peerId: "bob",
      image: kBob.avatar,
      presence: "offline"
    });
    assert.deepEqual(
      [owner, alice].map(({ badges }) => badges?.map((badge) => badge.icon)),
      [["crown"], undefined]
    );
  });

  test("resolves a row back to its menu target, a group to none", () => {
    const helper = agent("Helper", "alice");
    const model = usersModel(kAlice, [helper]);
    const [agents, requests, , , spectator] = model.nodes;

    assert.deepEqual(
      [agents, requests, spectator].map(({ children }) => model.target(children?.[0].id ?? "")),
      [
        { type: "agent", agent: helper },
        { type: "request", request: kRequest },
        { type: "user", entry: kBob }
      ]
    );
    for (const { id } of model.nodes) {
      assert.equal(model.target(id), undefined, id);
    }
  });

  test("offers an admin what it may do to each account", () => {
    for (const [viewer, target, actions] of [
      [kAlice, kBob, ["role", "remove"]],
      [kAlice, kAlice, ["role", "(remove)"]],
      [kAlice, kOwner, ["(role)", "(remove)"]],
      [kOwner, kBob, ["role", "transfer-ownership", "remove", "delete-account"]],
      [kOwner, kOwner, ["(role)", "(remove)"]],
      [kCarol, kBob, []]
    ] as const) {
      assert.deepEqual(
        ids(usersModel(viewer).menu({ type: "user", entry: target })),
        actions,
        `${viewer.username} on ${target.username}`
      );
    }
    assert.deepEqual(
      submenu(usersModel(kAlice), { type: "user", entry: kBob }),
      ["role:admin", "role:member", "(role:spectator)"]
    );
    assert.equal(parseRoleAction("role:member"), "member");
    assert.equal(parseRoleAction("remove"), null);
  });

  test("offers an admin to approve a request under any role or deny it", () => {
    const target = { type: "request", request: kRequest } as const;
    const model = usersModel(kAlice);

    assert.deepEqual(ids(model.menu(target)), ["approve", "deny"]);
    assert.deepEqual(submenu(model, target), ["role:admin", "role:member", "role:spectator"]);
    assert.deepEqual(usersModel(kCarol).menu(target), []);
  });

  test("lists connected agents first, own first, with owner and activity", () => {
    const [agents, next] = usersModel(kAlice, [
      agent("Zed", "carol"),
      agent("Scout", "alice", { label: "Placing trees · 50%", assetId: "scene-1" }),
      agent("Builder", "alice"),
      agent("Ghost", "nobody")
    ]).nodes;

    assert.deepEqual([agents.label, agents.detail], ["Agents", "4"]);
    assert.deepEqual(rows(agents.children), [
      ["Builder", "alice"],
      ["Scout", "alice"],
      ["Ghost", undefined],
      ["Zed", "carol"]
    ]);
    assert.deepEqual(
      agents.children?.map(({ badges }) => badges?.map((badge) => badge.title)),
      [undefined, ["Placing trees · 50%"], undefined, undefined]
    );
    assert.equal(next.label, "Access requests");
  });

  test("offers to disconnect only one's own agents", () => {
    const model = usersModel(kCarol);

    assert.deepEqual(ids(model.menu({ type: "agent", agent: agent("Own", "carol") })), ["disconnect"]);
    assert.deepEqual(model.menu({ type: "agent", agent: agent("Other", "alice") }), []);
  });
});
