// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { parseSetCookie } from "cookie";

// Import Internal Dependencies
import {
  REQUESTER,
  ROLES,
  RealmHarness,
  cookieHeaders
} from "../helpers/RealmHarness.ts";
import {
  Accounts,
  SessionCookie,
  type SessionCookieOptions
} from "#src/node.ts";

function signedInAlice(
  options?: SessionCookieOptions
) {
  const { database, ids: [alice] } = new RealmHarness(["Alice"]);
  const accounts = new Accounts({
    database,
    cookie: options && new SessionCookie(options)
  });

  return {
    accounts,
    alice,
    open: (secure = false) => accounts.openSession(alice, secure).cookie,
    [Symbol.dispose]: () => accounts[Symbol.dispose]()
  };
}

describe("SessionCookie", () => {
  test("issues an HttpOnly strict cookie, Secure over TLS, read among others", () => {
    using h = signedInAlice();

    const cookie = h.open(true);
    const { value, ...attributes } = parseSetCookie(cookie);

    assert.match(value ?? "", /^[\w-]{43}$/);
    assert.deepEqual(attributes, {
      name: "jolly_session",
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      path: "/",
      maxAge: 30 * 24 * 60 * 60
    });
    assert.equal(parseSetCookie(h.open()).secure, undefined);
    assert.equal(
      h.accounts.signedIn({ cookie: `theme=dark; ${cookieHeaders(cookie).cookie}` })?.id,
      h.alice
    );
  });

  test("ends a session after the time to live of its cookie", (t) => {
    t.mock.timers.enable({ apis: ["Date"] });
    using h = signedInAlice({ ttlMs: 2_000 });
    const cookie = h.open();
    const headers = cookieHeaders(cookie);

    assert.equal(parseSetCookie(cookie).maxAge, 2);
    t.mock.timers.tick(1_999);
    assert.equal(h.accounts.signedIn(headers)?.id, h.alice);
    t.mock.timers.tick(1);
    assert.equal(h.accounts.signedIn(headers), null);
  });

  test("ignores a request from another origin, another cookie name and an unknown token", () => {
    using h = signedInAlice({ name: "project_session" });
    const { cookie = "" } = cookieHeaders(h.open());
    const host = "studio.local";

    assert.equal(h.accounts.signedIn({ cookie, host, origin: "http://studio.local" })?.id, h.alice);
    for (const headers of [
      { cookie, host, origin: "http://evil.example" },
      { cookie, origin: "http://studio.local" },
      { cookie: cookie.replace("project", "jolly") },
      { cookie: "project_session=hunter2" },
      { cookie: `project_session=${"x".repeat(43)}` },
      {}
    ]) {
      assert.equal(h.accounts.signedIn(headers), null, JSON.stringify(headers));
    }
  });

  test("signs out once, clears the cookie and keeps the other sessions", () => {
    using h = signedInAlice();
    const headers = cookieHeaders(h.open());
    const other = cookieHeaders(h.open());
    const revoked: string[] = [];
    const [open, closed] = ["open", "closed"].map((id) => h.accounts.realm(id, { roles: ROLES }));
    open.watchRevocations((subject) => revoked.push(subject));
    closed.watchRevocations(() => assert.fail("a disposed realm still listens"));
    closed[Symbol.dispose]();

    const cleared = parseSetCookie(h.accounts.signOut({ ...REQUESTER, headers }));
    h.accounts.signOut({ ...REQUESTER, headers });
    h.accounts.signOut(REQUESTER);

    assert.deepEqual([cleared.name, cleared.value, cleared.maxAge], ["jolly_session", "", 0]);
    assert.equal(h.accounts.signedIn(headers), null);
    assert.equal(h.accounts.signedIn(other)?.id, h.alice);
    assert.deepEqual(revoked, [h.alice]);
  });
});
