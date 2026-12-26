// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { SignInDialog } from "../../../src/shell/account/SignInDialog.ts";
import {
  mount,
  settle
} from "../../helpers/elements.ts";
import {
  serveBackend,
  signIn
} from "../../helpers/studioBackend.ts";

// CONSTANTS
const kAda = {
  username: "ada",
  password: "correct horse battery"
};
const kPasswordHashWait = {
  timeout: 15_000
};

async function signInDialog() {
  const mounted = await mount(new SignInDialog());

  return {
    ...mounted,
    async submit(
      fields: Record<string, string>
    ): Promise<void> {
      await settle(mounted.element);
      for (const [name, value] of Object.entries(fields)) {
        Reflect.set(mounted.find(`input[name=${name}]`), "value", value);
      }
      await mounted.click("[data-action=submit]");
    }
  };
}

describe("SignInDialog", () => {
  test("registers an account, then signs back in once the password is right", async(t) => {
    await using backend = await serveBackend();
    using dialog = await signInDialog();
    const active = {
      status: "active",
      account: { username: "ada" }
    };

    const registration = dialog.element.ask(backend.browser().client, "register");
    await dialog.submit(kAda);
    assert.partialDeepStrictEqual(await registration, active);

    const login = dialog.element.ask(backend.browser().client, "login");
    await dialog.submit({ ...kAda, password: "wrong password" });
    await t.waitFor(() => assert.equal(
      dialog.text("[role=alert]"),
      "Wrong username or password."
    ), kPasswordHashWait);
    await dialog.submit(kAda);
    assert.partialDeepStrictEqual(await login, active);
  });

  test("tells a newcomer that their request waits for an admin", async(t) => {
    await using backend = await serveBackend({ join: "request" });
    await signIn(backend, "olga");
    using dialog = await signInDialog();

    void dialog.element.open(backend.browser().client);
    await settle(dialog.element);
    await dialog.click("[data-action=switch]");
    await dialog.submit(kAda);
    await t.waitFor(() => assert.equal(
      dialog.text("[role=status]"),
      "Request sent. Sign in once an admin approves it."
    ), kPasswordHashWait);
    assert.equal(dialog.find("jolly-dialog").getAttribute("heading"), "Sign in");

    await dialog.submit(kAda);
    await t.waitFor(() => assert.equal(
      dialog.text("[role=status]"),
      "Your access request awaits an admin's approval."
    ), kPasswordHashWait);
  });

  test("asks for the master password when the studio has one", async(t) => {
    await using backend = await serveBackend({ masterPassword: "open sesame please" });
    using dialog = await signInDialog();

    const registration = dialog.element.ask(backend.browser().client, "register");
    await dialog.submit(kAda);
    await t.waitFor(() => assert.equal(
      dialog.text("[role=alert]"),
      "This studio asks for its master password."
    ), kPasswordHashWait);
    await dialog.submit({ "master-password": "open sesame please" });

    assert.equal((await registration).status, "active");
  });
});
