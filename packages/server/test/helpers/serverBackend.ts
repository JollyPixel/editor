// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { Member } from "@jolly-pixel/accounts";

// Import Internal Dependencies
import {
  confirmedFetch,
  listenBackend,
  type Browser,
  type ListenBackendOptions,
  type ServedBackend
} from "#src/testing.ts";
import {
  openTestProject,
  testSeed
} from "./testProject.ts";

export interface SignedInBrowser extends Browser {
  account: Member;
  confirmed: Pick<Browser, "fetch">;
}

export interface TestBackend extends ServedBackend {
  signedIn(username?: string): Promise<SignedInBrowser>;
}

export async function serveBackend(
  options: ListenBackendOptions = {}
): Promise<TestBackend> {
  const server = await listenBackend(await openTestProject(), {
    ...options,
    seed: await testSeed()
  });

  return {
    ...server,
    async signedIn(username = "Alice") {
      const browser = server.browser();
      const registration = await browser.client.register(username, "correct horse");
      assert.ok(registration.status === "active");

      return {
        ...browser,
        account: registration.account,
        confirmed: {
          fetch: confirmedFetch(browser, "correct horse")
        }
      };
    }
  };
}
