// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  ACCOUNTS_URL_PATH,
  AccountsClient,
  INVITATION_PARAM
} from "@jolly-pixel/accounts";
import { INVITATIONS_URL_PATH } from "@jolly-pixel/server";
import { browser } from "@jolly-pixel/server/testing";

// Import Internal Dependencies
import { InvitationsClient } from "../../src/invitations/InvitationsClient.ts";
import { StudioInvitations } from "../../src/invitations/StudioInvitations.ts";
import { serveBackend } from "../helpers/studioBackend.ts";

// CONSTANTS
const kPassword = "p".repeat(43);

describe("/api/invitations/", () => {
  test("gives a link to the project that registers one account with the invited role", async() => {
    await using backend = await serveBackend({ join: "invite" });
    const accountsUrl = new URL(`.${ACCOUNTS_URL_PATH}`, backend.url);
    const page = browser(accountsUrl);
    await page.client.register("Alice", kPassword);
    const invitations = new StudioInvitations(
      new InvitationsClient({
        url: new URL(`.${INVITATIONS_URL_PATH}`, backend.url),
        fetch: page.fetch
      }),
      `${backend.url.href}?tab=settings#general`
    );

    const created = await invitations.create({ role: "member", email: null });
    assert.ok(created !== null);
    const link = new URL(created.url);

    assert.equal(`${link.origin}${link.pathname}`, backend.url.href);
    assert.deepEqual([...link.searchParams.keys()], [INVITATION_PARAM]);
    assert.equal(link.hash, "");
    assert.deepEqual(invitations.invitations, [created.invitation]);

    const invited = new AccountsClient({
      url: accountsUrl,
      fetch: browser(accountsUrl).fetch,
      invitation: link.searchParams.get(INVITATION_PARAM) ?? undefined
    });
    const registration = await invited.register("Bob", kPassword);
    assert.ok(registration.status === "active");
    assert.equal(registration.account.role, "member");

    await invitations.load();
    assert.deepEqual(invitations.invitations, []);
  });
});
