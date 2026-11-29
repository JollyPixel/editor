// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Third-party Dependencies
import { newCredentialsBody } from "@jolly-pixel/accounts";
import {
  Accounts,
  SessionCookie
} from "@jolly-pixel/accounts/node";

// Import Internal Dependencies
import { cookieDetails } from "../../../src/main/sessions/cookieDetails.ts";

// CONSTANTS
const kUrl = new URL("http://127.0.0.1:4100/p/castle/");

describe("cookieDetails", () => {
  it("keeps every attribute of the session cookie the accounts issue", async(t) => {
    using accounts = await Accounts.open({
      cookie: new SessionCookie({ name: "jolly_session", ttlMs: 60_000 })
    });
    const owner = await accounts.createOwner(
      await newCredentialsBody("Alice", "correct horse battery staple")
    );
    const { cookie } = accounts.openSession(owner.id, false);
    t.mock.timers.enable({ apis: ["Date"], now: 0 });

    assert.deepEqual(cookieDetails(kUrl, cookie), {
      url: "http://127.0.0.1:4100",
      name: "jolly_session",
      value: cookie.slice("jolly_session=".length, cookie.indexOf(";")),
      path: "/",
      httpOnly: true,
      secure: undefined,
      sameSite: "strict",
      expirationDate: 60
    });
  });

  it("refuses a cookie without a lifetime", () => {
    assert.throws(
      () => cookieDetails(kUrl, "jolly_session=token; Path=/"),
      { message: "The session cookie \"jolly_session\" has no value or lifetime." }
    );
  });
});
