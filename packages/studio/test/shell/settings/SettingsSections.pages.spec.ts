// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { ProjectRights } from "@jolly-pixel/server";

// Import Internal Dependencies
import { STUDIO_PREFERENCES } from "../../../shared/preferences.ts";
import { SettingsSections } from "../../../src/shell/settings/SettingsSections.ts";

// CONSTANTS
const kSections = new SettingsSections({
  user: {
    online: true,
    rights: new ProjectRights({
      share: true,
      export: true,
      readSettings: true,
      editSettings: true,
      audit: true,
      manageAccess: true
    })
  },
  shellScopes: [STUDIO_PREFERENCES]
});

describe("SettingsSections pages", () => {
  test("counts the pending access requests on Invitations only", () => {
    const roster = {
      requests: [
        {
          id: "1",
          username: "ada"
        },
        {
          id: "2",
          username: "bob"
        }
      ]
    };

    const counts = [...kSections]
      .map((section) => [section.id, section.pending?.(roster) ?? 0])
      .filter(([, count]) => count !== 0);
    assert.deepEqual(counts, [["project-invitations", 2]]);
  });

  test("keeps single-column pages narrow", () => {
    const narrow = [...kSections]
      .filter((section) => section.wide !== true)
      .map((section) => section.id);

    assert.deepEqual(narrow, ["account", "access-keys", "project-audit"]);
  });
});
