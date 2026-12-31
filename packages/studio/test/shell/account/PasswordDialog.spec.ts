// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { StudioClients } from "../../../src/api/StudioClients.ts";
import { PasswordDialog } from "../../../src/shell/account/PasswordDialog.ts";
import {
  mount,
  settle
} from "../../helpers/elements.ts";
import {
  PASSWORD,
  serveBackend
} from "../../helpers/studioBackend.ts";

// CONSTANTS
const kPasswordHashWait = {
  timeout: 15_000
};

describe("PasswordDialog", () => {
  test("asks until the password is right, then lets the refused change through", async(t) => {
    await using backend = await serveBackend();
    const page = backend.browser();
    await page.client.register("ada", PASSWORD);
    using dialog = await mount(new PasswordDialog(page.client));
    const { agentTokens } = StudioClients.at(backend.url, {
      fetch: page.fetch,
      confirm: () => dialog.element.open()
    });

    const created = agentTokens.create("Builder");
    await t.waitFor(() => assert.ok(dialog.element._dialog.open));
    for (const password of ["wrong horse", PASSWORD]) {
      await settle(dialog.element);
      Reflect.set(dialog.find("input"), "value", password);
      await dialog.click("[data-action=submit]");
      if (password !== PASSWORD) {
        await t.waitFor(() => assert.equal(
          dialog.text("[role=alert]"),
          "Wrong password."
        ), kPasswordHashWait);
      }
    }

    assert.equal((await created).token.name, "Builder");
  });

  test("leaves everything as it was when dismissed", async(t) => {
    await using backend = await serveBackend();
    const page = backend.browser();
    await page.client.register("ada", PASSWORD);
    using dialog = await mount(new PasswordDialog(page.client));
    const { agentTokens } = StudioClients.at(backend.url, {
      fetch: page.fetch,
      confirm: () => dialog.element.open()
    });

    const created = assert.rejects(agentTokens.create("Builder"), {
      name: "ConfirmationDeclinedError"
    });
    await t.waitFor(() => assert.ok(dialog.element._dialog.open));
    await dialog.click("[data-action=cancel]");

    await created;
    assert.deepEqual((await agentTokens.list()).tokens, []);
  });
});
