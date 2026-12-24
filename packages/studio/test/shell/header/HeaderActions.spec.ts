// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { ProjectRights } from "@jolly-pixel/server";

// Import Internal Dependencies
import { AccountBadge } from "../../../src/shell/account/AccountBadge.ts";
import { HeaderActions } from "../../../src/shell/header/HeaderActions.ts";
import { mount } from "../../helpers/elements.ts";

describe("HeaderActions", () => {
  test("asks the shell for the console, the docs and the settings", async() => {
    using actions = await mount(new HeaderActions());
    const asked: string[] = [];
    for (const type of ["console-toggle", "docs-open", "settings-open"]) {
      actions.element.addEventListener(type, () => asked.push(type));
    }

    for (const label of ["Search", "Docs", "Settings"]) {
      await actions.click(`[label=${label}]`);
    }

    assert.deepEqual(asked, ["console-toggle", "docs-open", "settings-open"]);
    assert.equal(actions.all("[icon=chat]").length, 0);
  });

  test("offers the export to whoever may export only", async() => {
    for (const allowed of [true, false]) {
      const user = Object.assign(new EventTarget(), {
        rights: new ProjectRights({
          share: false,
          export: allowed,
          readSettings: false,
          editSettings: false,
          audit: false,
          manageAccess: false
        })
      });
      using actions = await mount(
        Object.assign(new HeaderActions(), { user: user as never })
      );

      assert.equal(actions.find("[label=Export]").hasAttribute("disabled"), !allowed);
    }
  });
});

describe("AccountBadge", () => {
  test("shows who is signed in and opens their settings", async() => {
    using visitor = await mount(new AccountBadge());
    assert.equal(visitor.all("jolly-button").length, 0);

    using badge = await mount(Object.assign(new AccountBadge(), {
      account: {
        id: "ada",
        username: "Ada"
      } as never
    }));
    const sections: unknown[] = [];
    badge.element.addEventListener("settings-open", ({ section }) => sections.push(section));
    await badge.click("[data-action=account]");

    assert.equal(badge.text(".account-name"), "Ada");
    assert.deepEqual(sections, ["account"]);
  });
});
