// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { Member } from "@jolly-pixel/accounts";

// Import Internal Dependencies
import {
  SessionRenewal,
  type SessionRenewalOptions
} from "../../src/accounts/SessionRenewal.ts";
import { ALICE } from "../helpers/account.ts";

function renewalProbe(
  options: Partial<SessionRenewalOptions>
) {
  const outcomes: string[] = [];
  const renewal = new SessionRenewal({
    accountId: ALICE.id,
    currentAccount: async() => null,
    signIn: async() => ALICE,
    reload: () => outcomes.push("reload"),
    ...options
  });
  renewal.onRenewed(() => outcomes.push("renewed"));
  renewal.onRenewed(() => assert.fail("unsubscribed"))();

  return { renewal, outcomes };
}

describe("SessionRenewal", () => {
  test("renews the same account, and reloads for another or when the check fails", async() => {
    const bob = { ...ALICE, id: "bob-id" };
    for (const [name, options, outcome] of [
      ["valid again", {
        currentAccount: async() => ALICE,
        signIn: () => assert.fail("asked to sign in")
      }, "renewed"],
      ["another account", { signIn: async() => bob }, "reload"],
      ["offline", { currentAccount: () => Promise.reject(new Error("offline")) }, "reload"]
    ] as const) {
      const { renewal, outcomes } = renewalProbe(options);

      await renewal.renew();

      assert.deepEqual(outcomes, [outcome], name);
    }
  });

  test("asks to sign in once for refusals that arrive while it is renewing", async() => {
    const signedIn = Promise.withResolvers<Member>();
    let signIns = 0;
    const { renewal, outcomes } = renewalProbe({
      signIn: () => {
        signIns++;

        return signedIn.promise;
      }
    });

    const refusals = [renewal.renew(), renewal.renew()];
    signedIn.resolve(ALICE);
    await Promise.all(refusals);
    assert.equal(signIns, 1);
    await renewal.renew();

    assert.equal(signIns, 2);
    assert.deepEqual(outcomes, ["renewed", "renewed"]);
  });
});
