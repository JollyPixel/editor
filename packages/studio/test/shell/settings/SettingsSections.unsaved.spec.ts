// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  DEFAULT_PROJECT_SECTIONS,
  KindFilter,
  ProjectRights
} from "@jolly-pixel/server";

// Import Internal Dependencies
import { KindOptionsDraft } from "../../../src/project/KindOptionsDraft.ts";
import { ProjectDrafts } from "../../../src/project/ProjectDrafts.ts";
import { ProjectLinkList } from "../../../src/project/ProjectLinkList.ts";
import { SettingsSections } from "../../../src/shell/settings/SettingsSections.ts";
import { MOON_SETTINGS } from "../../helpers/gameSettings.ts";

// CONSTANTS
const kKindPackage = "@jolly-pixel/asset.voxel-map";
const kSettings = new SettingsSections({
  user: {
    kind: "member",
    rights: new ProjectRights({
      share: true,
      export: true,
      readSettings: true,
      editSettings: true,
      audit: true,
      manageAccess: true
    })
  },
  shellScopes: [],
  kindPackages: [
    {
      name: kKindPackage,
      kinds: ["voxelmap"],
      configurable: true,
      sceneComponents: []
    }
  ]
});

function projectDrafts(): ProjectDrafts {
  const drafts = new ProjectDrafts(() => undefined);
  drafts.rebase({
    revision: "1",
    name: "project",
    editors: [],
    kinds: [
      {
        name: kKindPackage,
        options: { size: 8 },
        sections: []
      }
    ],
    available: [],
    physicsPackages: [],
    access: {
      defaultRole: "member",
      roles: {
        member: {}
      },
      join: "open",
      guests: false,
      listed: false,
      description: ""
    },
    ...DEFAULT_PROJECT_SECTIONS,
    runtimeOptions: {}
  });

  return drafts;
}

describe("SettingsSections unsaved marks", () => {
  test("marks the page that holds each unsaved section, and the Project tab", () => {
    const access = projectDrafts().section("access").current;
    assert.ok(access !== null);
    const cases: Array<[edit: (drafts: ProjectDrafts) => void, expected: string[]]> = [
      [() => undefined, []],
      [(drafts) => drafts.edit("access", access.withJoin("request")), ["project-general"]],
      [(drafts) => drafts.edit("access", access.withListing(true)), ["project-general"]],
      [(drafts) => drafts.edit("access", access.withGuests(true)), ["project-general"]],
      [(drafts) => drafts.edit("access", access.withDescription("A castle")), ["project-general"]],
      [(drafts) => drafts.edit("access", access.addRole("editor")), ["project-access"]],
      [
        (drafts) => drafts.edit("access", access.addRole("editor").withDefaultRole("editor")),
        ["project-general", "project-access"]
      ],
      [
        (drafts) => drafts.edit("links", ProjectLinkList.from(["https://castle.dev/"])),
        ["project-general"]
      ],
      [(drafts) => drafts.edit("kindFilter", new KindFilter(["voxelmap"])), ["project-general"]],
      [(drafts) => drafts.edit("game", { start: "arena" }), ["project-game"]],
      [(drafts) => drafts.edit("loop", MOON_SETTINGS.loop), ["project-game"]],
      [(drafts) => drafts.edit("physics", MOON_SETTINGS.physics), ["project-game"]],
      [(drafts) => drafts.edit("snapshot", { delay: 500, maxDelay: 30_000 }), ["project-storage"]],
      [
        (drafts) => drafts.edit("audit", { keepRowsDays: 365, keepVersionsDays: null }),
        ["project-storage"]
      ],
      [
        (drafts) => drafts.edit("kinds", KindOptionsDraft.from([
          {
            name: kKindPackage,
            options: { size: 16 },
            sections: []
          }
        ])),
        [`kind-package:${kKindPackage}`]
      ]
    ];

    for (const [edit, expected] of cases) {
      const drafts = projectDrafts();
      edit(drafts);

      assert.deepEqual(
        [...kSettings].filter((section) => section.unsaved?.(drafts)).map(({ id }) => id),
        expected,
        String(edit)
      );
      assert.deepEqual(
        kSettings.tabs.filter((tab) => tab.unsaved(drafts)).map(({ id }) => id),
        expected.length === 0 ? [] : ["project"]
      );
    }
  });
});
