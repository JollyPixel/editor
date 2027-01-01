// Import Node.js Dependencies
import type { IncomingHttpHeaders } from "node:http";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { PeerIdentity } from "@jolly-pixel/network";

// Import Internal Dependencies
import {
  confirmed,
  OTHER_REALM,
  REALM,
  REQUESTER,
  ROLES,
  RealmHarness,
  cookieHeaders,
  createDatabase,
  credentials
} from "./helpers/RealmHarness.ts";
import { solidPng } from "./helpers/solidPng.ts";
import { parseAgentProfile } from "#src/agent/AgentToken.ts";
import { Membership } from "#src/realm/Membership.ts";
import {
  AccountPendingError,
  Accounts,
  InvalidCredentialsError,
  MembershipRequiredError,
  type AccountsRealm
} from "#src/node.ts";

function authenticate(
  realm: AccountsRealm,
  headers: IncomingHttpHeaders,
  credential?: string
): PeerIdentity | null {
  return realm.authenticate({
    clientId: "client",
    url: "/ws-sync",
    headers,
    defaultRole: "spectator",
    credential
  });
}

describe("AccountsRealm sign-in", () => {
  test("signs in the members of the realm, others server-wide only", async() => {
    using accounts = new Accounts({ database: createDatabase() });
    const realm = accounts.realm(REALM, { roles: ROLES });
    const other = accounts.realm(OTHER_REALM, { roles: ROLES });
    const alice = await realm.register(credentials("Alice"), REQUESTER);
    const bob = await realm.register(credentials("Bob"), REQUESTER);
    assert.ok(alice.status === "active" && bob.status === "pending");
    const headers = cookieHeaders(bob.cookie);

    assert.deepEqual(realm.signedIn(cookieHeaders(alice.cookie)), alice.account);
    assert.equal(accounts.signedIn(headers)?.username, "Bob");
    assert.equal(realm.signedIn(headers), null);
    await assert.rejects(realm.login(credentials("bob"), REQUESTER), AccountPendingError);
    await assert.rejects(other.login(credentials("bob"), REQUESTER), MembershipRequiredError);
    await assert.rejects(
      realm.login(credentials("bob", { password: "w".repeat(43) }), REQUESTER),
      InvalidCredentialsError
    );

    realm.invite(alice.account.id, "bob", "member", confirmed);
    const { account, cookie } = await realm.login(credentials("bob"), REQUESTER);

    assert.deepEqual([account.username, account.role], ["Bob", "member"]);
    assert.deepEqual(realm.signedIn(cookieHeaders(cookie)), account);
    assert.equal(other.signedIn(cookieHeaders(cookie)), null);
  });
});

describe("AccountsRealm.authenticate", () => {
  test("identifies the member of a session cookie, with its avatar, and refuses an outsider", async() => {
    using h = new RealmHarness(["Alice", "Bob"]);
    const [alice, bob] = h.ids;
    using accounts = new Accounts({ database: h.database });
    const other = accounts.realm(OTHER_REALM, { roles: ROLES });
    const [asAlice, asBob] = [alice, bob].map(
      (id) => cookieHeaders(accounts.openSession(id, false).cookie)
    );

    assert.deepEqual(authenticate(h.realm, asAlice), {
      subject: alice,
      role: "admin",
      profile: {
        username: "Alice",
        peerId: alice,
        avatar: null
      }
    });
    assert.equal(authenticate(h.realm, {}), null);
    assert.equal(authenticate(h.realm, asBob)?.role, "spectator");
    assert.equal(authenticate(other, asBob), null);

    const { avatar } = await accounts.replaceAvatar(alice, await solidPng());
    assert.equal(authenticate(h.realm, asAlice)?.profile?.avatar, avatar);
  });

  test("identifies a share link token as a guest with a peer id per connection", () => {
    using h = new RealmHarness(["Alice"]);
    const { id, token } = h.realm.shareLinks.create({
      assetId: "map-1",
      createdBy: h.ids[0],
      expiresAt: null
    });

    const [first, second] = [1, 2].map(() => authenticate(h.realm, {}, token));

    assert.deepEqual(first, {
      subject: `share:${id}`,
      role: "guest",
      profile: {
        username: "Guest",
        peerId: first?.profile?.peerId,
        avatar: null,
        via: "link",
        visitor: true
      }
    });
    assert.match(String(first?.profile?.peerId), /^[\da-f-]{36}$/);
    assert.notEqual(first?.profile?.peerId, second?.profile?.peerId);
  });

  test("identifies an agent token by its name with the current role of its owner in the realm", () => {
    using h = new RealmHarness(["Alice", "Bob"]);
    const [alice, bob] = h.ids;
    const { token, value } = h.realm.agentTokens.create({
      ownerId: bob,
      name: "Builder"
    }, confirmed);

    const identity = authenticate(h.realm, {}, value);
    const agent = {
      username: "Builder",
      peerId: token.id,
      via: "golem",
      ownerId: bob
    };

    assert.deepEqual(identity, {
      subject: `agent:${token.id}`,
      role: "spectator",
      profile: {
        ...agent,
        avatar: null
      }
    });
    assert.deepEqual(parseAgentProfile(identity?.profile ?? {}), agent);
    assert.equal(parseAgentProfile({ ...agent, via: "link" }), null);

    h.enroll(Membership.active(REALM, bob, "member"));
    assert.equal(authenticate(h.realm, {}, value)?.role, "member");
    h.enroll(Membership.request(REALM, bob, "member"));
    assert.equal(authenticate(h.realm, {}, value), null);
    assert.equal(h.realm.member(alice)?.role, "admin");
  });

  test("refuses an unknown, revoked or foreign credential, even beside a valid session cookie", () => {
    using h = new RealmHarness(["Alice"]);
    const [alice] = h.ids;
    using other = new RealmHarness([], {
      database: h.database,
      realmId: OTHER_REALM
    });
    using accounts = new Accounts({ database: h.database });
    const headers = cookieHeaders(accounts.openSession(alice, false).cookie);
    const revoked = h.realm.agentTokens.create({ ownerId: alice }, confirmed);
    h.realm.agentTokens.revoke(alice, revoked.token.id);
    const link = other.realm.shareLinks.create({
      assetId: "map-1",
      createdBy: alice,
      expiresAt: null
    });
    const agent = other.realm.agentTokens.create({ ownerId: alice }, confirmed);

    for (const credential of ["unknown", revoked.value, link.token, agent.value]) {
      assert.equal(authenticate(h.realm, headers, credential), null);
    }
    assert.notEqual(authenticate(other.realm, {}, link.token), null);
    assert.notEqual(authenticate(other.realm, {}, agent.value), null);
  });
});

describe("AccountsRealm.watchProfiles", () => {
  test("reports the new avatar of a member or an agent of the realm, until stopped", async() => {
    using h = new RealmHarness(["Alice", "Bob"]);
    const [alice, bob] = h.ids;
    using accounts = new Accounts({ database: h.database });
    const realm = accounts.realm(OTHER_REALM, { roles: ROLES });
    const { token, value } = realm.agentTokens.create({ ownerId: alice }, confirmed);
    const changes: unknown[] = [];
    const stop = realm.watchProfiles((...change) => changes.push(change));

    const { avatar } = await accounts.replaceAvatar(alice, await solidPng());
    await accounts.replaceAvatar(bob, await solidPng());
    const agent = await realm.agentTokens.replaceAvatar(alice, token.id, await solidPng());
    stop();
    await accounts.replaceAvatar(alice, await solidPng());

    assert.deepEqual(changes, [
      [alice, { avatar }],
      [`agent:${token.id}`, { avatar: agent.avatar }]
    ]);
    assert.equal(authenticate(realm, {}, value)?.profile?.avatar, agent.avatar);
    assert.ok(agent.avatar?.endsWith(`?v=${accounts.agentAvatar(token.id)?.hash}`));
  });
});
