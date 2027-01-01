// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { PEOPLE_PREFERENCES } from "@jolly-pixel/editor.host/preferences";
import { Preferences } from "@jolly-pixel/preferences";
import { ProjectRights } from "@jolly-pixel/server";
import { peerIdentity } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { AccountBadge } from "../../../src/shell/account/AccountBadge.ts";
import { GuestBadge } from "../../../src/shell/account/GuestBadge.ts";
import { HeaderActions } from "../../../src/shell/header/HeaderActions.ts";
import { PeopleMenu } from "../../../src/shell/header/PeopleMenu.ts";
import {
  mount,
  settle
} from "../../helpers/elements.ts";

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
        kind: "member",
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

describe("PeopleMenu", () => {
  test("saves who is shown and says when people are hidden", async() => {
    const preferences = new Preferences();
    using menu = await mount(Object.assign(new PeopleMenu(), { preferences }));
    assert.equal(menu.find("jolly-button").getAttribute("icon"), "users");

    menu.find("jolly-context-menu").dispatchEvent(new CustomEvent("jolly-context-action", {
      detail: { id: "members" }
    }));
    await settle(menu.element);

    assert.equal(preferences.values(PEOPLE_PREFERENCES).shown, "members");
    assert.equal(menu.find("jolly-button").getAttribute("icon"), "users-off");
    assert.equal(menu.find("jolly-button").getAttribute("label"), "Show people: Members");
  });
});

describe("GuestBadge", () => {
  test("names the guest and lets them sign in", async() => {
    let asked = 0;
    using badge = await mount(Object.assign(new GuestBadge(), {
      guest: {
        identity: peerIdentity("Guest25050", "g"),
        signIn: async() => {
          asked++;
        }
      }
    }));

    await badge.click("[data-action=sign-in]");

    assert.equal(badge.text(".guest-name"), "Guest25050");
    assert.equal(asked, 1);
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
