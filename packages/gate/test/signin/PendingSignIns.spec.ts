// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  GitHubProvider,
  NextPath,
  PendingSignIns,
  createAuthorizationRequest,
  type ProviderStage
} from "../../src/index.ts";
import { CLIENT } from "../helpers/FakeWeb.ts";

// CONSTANTS
const kSignIn: ProviderStage = {
  stage: "provider",
  provider: new GitHubProvider({ ...CLIENT, redirectUri: "" }),
  request: createAuthorizationRequest(),
  destination: NextPath.HOME
};

describe("PendingSignIns", () => {
  test("hands a sign-in back by its ticket and stage until it is closed", () => {
    const pending = new PendingSignIns({ timeout: 1000 });
    const ticket = pending.open(kSignIn);

    assert.notEqual(ticket, pending.open(kSignIn));
    assert.equal(pending.peek(ticket, "provider"), kSignIn);
    assert.equal(pending.peek(ticket, "username"), null);
    pending.close(ticket);
    for (const gone of [ticket, undefined, "forged"]) {
      assert.equal(pending.peek(gone, "provider"), null, String(gone));
    }
  });

  test("forgets a sign-in once its timeout has passed", () => {
    let now = 0;
    const pending = new PendingSignIns({ timeout: 1000, clock: () => now });
    const [peeked, pruned] = [pending.open(kSignIn), pending.open(kSignIn)];

    now = 999;
    assert.equal(pending.peek(peeked, "provider"), kSignIn);
    now = 1000;
    assert.equal(pending.peek(peeked, "provider"), null);
    pending.open(kSignIn);
    now = 0;
    assert.equal(pending.peek(peeked, "provider"), null);
    assert.equal(pending.peek(pruned, "provider"), null);
  });

  test("drops the oldest sign-in when full", () => {
    const pending = new PendingSignIns({ timeout: 1000, capacity: 2 });
    const tickets = [pending.open(kSignIn), pending.open(kSignIn), pending.open(kSignIn)];

    assert.deepEqual(
      tickets.map((ticket) => pending.peek(ticket, "provider")),
      [null, kSignIn, kSignIn]
    );
  });
});
