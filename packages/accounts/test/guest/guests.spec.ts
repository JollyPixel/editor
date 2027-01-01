// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import type { IncomingHttpHeaders } from "node:http";

// Import Third-party Dependencies
import type { PeerIdentity } from "@jolly-pixel/network";

// Import Internal Dependencies
import {
  REALM,
  REQUESTER,
  ROLES,
  RealmHarness,
  cookieHeaders,
  createDatabase
} from "../helpers/RealmHarness.ts";
import {
  Accounts,
  GuestsRefusedError,
  type AccountsRealm
} from "#src/node.ts";

function connect(
  realm: AccountsRealm,
  headers: IncomingHttpHeaders,
  url = "/p/castle/ws-sync?guest"
): PeerIdentity | null {
  return realm.authenticate({
    clientId: "client",
    url,
    headers,
    defaultRole: "member"
  });
}

describe("AccountsRealm guests", () => {
  test("names a guest once, whatever the connection, and another guest apart", () => {
    using h = new RealmHarness(["Alice"], { guests: true });
    const { guest, cookie } = h.realm.guests.enter(REQUESTER);
    const headers = cookieHeaders(cookie);

    assert.match(guest.username, /^Guest[1-9]\d{4}$/);
    assert.deepEqual(connect(h.realm, headers), {
      subject: `guest:${guest.id}`,
      role: "guest",
      profile: {
        username: guest.username,
        peerId: guest.id,
        avatar: null,
        via: "guest",
        visitor: true
      }
    });
    assert.deepEqual(h.realm.guests.enter({ ...REQUESTER, headers }).guest, guest);
    assert.notEqual(h.realm.guests.enter(REQUESTER).guest.id, guest.id);
  });

  test("never takes a connection for a guest's unless it asks to be one", () => {
    using h = new RealmHarness(["Alice"], { guests: true });
    const headers = cookieHeaders(h.realm.guests.enter(REQUESTER).cookie);

    assert.equal(connect(h.realm, headers, "/p/castle/ws-sync"), null);
    assert.equal(connect(h.realm, {}), null);
  });

  test("keeps a guest connection one when a member signed in beside it", () => {
    using h = new RealmHarness(["Alice"], { guests: true });
    using accounts = new Accounts({ database: h.database });
    const session = cookieHeaders(accounts.openSession(h.ids[0], false).cookie);
    const guest = cookieHeaders(h.realm.guests.enter(REQUESTER).cookie);
    const headers = { cookie: `${session.cookie}; ${guest.cookie}` };

    assert.equal(connect(h.realm, headers)?.role, "guest");
    assert.equal(connect(h.realm, headers, "/p/castle/ws-sync")?.role, "admin");
    assert.equal(h.realm.resolveRole(headers), "admin");
  });

  test("refuses guests while closed to them, and once closed again", () => {
    using h = new RealmHarness(["Alice"]);

    assert.throws(() => h.realm.guests.enter(REQUESTER), GuestsRefusedError);
    assert.equal(h.realm.resolveRole({}), null);

    h.realm.guests.replaceOpen(true);
    const headers = cookieHeaders(h.realm.guests.enter(REQUESTER).cookie);
    assert.equal(h.realm.resolveRole({}), "guest");

    let closings = 0;
    h.realm.guests.watchClosed(() => closings++);
    h.realm.guests.replaceOpen(false);
    h.realm.guests.replaceOpen(false);
    assert.equal(connect(h.realm, headers), null);
    assert.equal(closings, 1);
  });

  test("refuses guests while the server has no owner", () => {
    using accounts = new Accounts({ database: createDatabase() });
    const realm = accounts.realm(REALM, {
      roles: ROLES,
      guests: true
    });

    assert.throws(() => realm.guests.enter(REQUESTER), GuestsRefusedError);
    assert.equal(realm.resolveRole({}), null);
  });
});
