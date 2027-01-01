// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  ProjectRights,
  type EditorScopes
} from "@jolly-pixel/server";

// Import Internal Dependencies
import {
  SHELL_PREFERENCES,
  STUDIO_PREFERENCES
} from "../../../shared/preferences.ts";
import {
  SettingsSections,
  type SettingsSectionsOptions
} from "../../../src/shell/settings/SettingsSections.ts";
import {
  kindEntry,
  kindSet
} from "../../helpers/assets.ts";
import {
  chordScope,
  toggleScope
} from "../../helpers/preferenceScopes.ts";

// CONSTANTS
const kPixelArt = toggleScope("pixel-art", "Pixel art");
const kPixelArtKeys = chordScope("pixel-art-keybindings", "Pixel art");
const kVoxelMap = toggleScope("voxel-map", "Voxel map");
const kVoxelMapEditor: EditorScopes = {
  name: "voxel-map",
  kinds: ["voxelmap"],
  scopes: [kVoxelMap],
  shared: [kPixelArt, kPixelArtKeys]
};
const kPixelArtEditor: EditorScopes = {
  name: "pixel-art",
  kinds: ["pixelart"],
  scopes: [kPixelArt, kPixelArtKeys],
  shared: []
};
const kEveryRight = {
  share: true,
  export: true,
  readSettings: true,
  editSettings: true,
  audit: true,
  manageAccess: true
};
const kYou = ["account", "appearance", "studio", "access-keys"];
const kAllEditors = ["viewport", "color-picker"];

function sections(
  rights = ProjectRights.NONE,
  options: Partial<SettingsSectionsOptions> = {}
): SettingsSections {
  return new SettingsSections({
    user: {
      kind: "member",
      rights
    },
    shellScopes: [...SHELL_PREFERENCES.scopes, ...SHELL_PREFERENCES.common],
    editors: [kVoxelMapEditor, kPixelArtEditor],
    kindPackages: [
      {
        name: "@jolly-pixel/asset.voxel-map",
        kinds: ["voxelmap", "blockset"],
        configurable: true,
        sceneComponents: []
      },
      {
        name: "@jolly-pixel/asset.font",
        kinds: ["font"],
        configurable: false,
        sceneComponents: []
      }
    ],
    kinds: kindSet([
      kindEntry("voxelmap", "Voxel map", [".voxelmap.json"], { icon: "kind:voxelmap" }),
      kindEntry("pixelart", "Pixel art", [".pixelart.json"], { icon: "kind:pixelart" }),
      kindEntry("blockset", "Blockset", [".blockset.json"])
    ]),
    ...options
  });
}

function offlineSections(
  shellScopes: SettingsSectionsOptions["shellScopes"]
): SettingsSections {
  return new SettingsSections({
    user: {
      kind: "offline",
      rights: ProjectRights.NONE
    },
    shellScopes
  });
}

function outline(
  settings: SettingsSections
): Record<string, Record<string, string[]>> {
  return Object.fromEntries(settings.tabs.map((tab) => [
    tab.id,
    Object.fromEntries(tab.groups.map(
      (group) => [group.id, group.sections.map((section) => section.id)]
    ))
  ]));
}

function page(
  settings: SettingsSections,
  id: string
) {
  const section = settings.find(id);
  assert.ok(section?.kind === "preferences", id);

  return {
    label: section.label,
    icon: section.icon,
    forms: section.forms.map((scope) => scope.name),
    keys: section.keyBindings.map((scope) => scope.name)
  };
}

describe("SettingsSections under You", () => {
  test("groups editor pages after You, each scope under the editor declaring it", () => {
    const settings = sections();

    assert.deepEqual(outline(settings), {
      you: {
        you: kYou,
        "all-editors": kAllEditors,
        editors: ["editor:voxel-map", "editor:pixel-art"]
      }
    });
    assert.deepEqual(page(settings, "editor:pixel-art"), {
      label: "Pixel art",
      icon: "kind:pixelart",
      forms: ["pixel-art"],
      keys: ["pixel-art-keybindings"]
    });
    assert.deepEqual(page(settings, "editor:voxel-map"), {
      label: "Voxel map",
      icon: "kind:voxelmap",
      forms: ["voxel-map"],
      keys: []
    });
  });

  test("shows a shared scope under the first editor reading it when no editor declares it", () => {
    const { forms, keys } = page(
      sections(undefined, { editors: [kVoxelMapEditor] }),
      "editor:voxel-map"
    );

    assert.deepEqual(forms, ["voxel-map", "pixel-art"]);
    assert.deepEqual(keys, ["pixel-art-keybindings"]);
  });

  test("leaves out a group with no section and the Project tab without project rights", () => {
    assert.deepEqual(outline(sections(undefined, { editors: [] })), {
      you: {
        you: kYou,
        "all-editors": kAllEditors
      }
    });
  });

  test("leaves a guest their own preferences only", () => {
    const guest = sections(ProjectRights.NONE, {
      user: {
        kind: "guest",
        rights: ProjectRights.NONE
      }
    });

    assert.deepEqual(guest.tabs.map(({ id }) => id), ["you"]);
    assert.equal(guest.find("access-keys"), undefined);
  });

  test("gathers the shell scopes into Appearance, Studio, Viewport and Color picker", () => {
    const settings = sections();

    for (const [id, forms, keys] of [
      ["appearance", ["studio"], []],
      ["studio", ["studio-general", "people", "lantern"], []],
      ["viewport", ["runtime", "camera"], ["camera"]],
      ["color-picker", ["color-picker"], []]
    ] as const) {
      const shown = page(settings, id);

      assert.deepEqual([shown.forms, shown.keys], [forms, keys], id);
    }
    assert.deepEqual(
      settings.shortcutScopes.map((scope) => scope.name),
      ["camera", "pixel-art-keybindings"]
    );
  });

  test("offline, keeps the Account and Game pages, and a page for each scope no other lists", () => {
    const settings = offlineSections([STUDIO_PREFERENCES, toggleScope("tours", "Tours")]);

    assert.deepEqual(outline(settings), {
      you: {
        you: ["account", "appearance", "tours"]
      },
      project: {
        project: ["project-game"]
      }
    });
    assert.equal(settings.first?.id, "account");
    assert.equal(settings.find("project-game")?.kind, "offline-game");
  });
});

describe("SettingsSections under Project", () => {
  const everything = sections(new ProjectRights(kEveryRight));

  test("shows the sections the role reads", () => {
    const project = ["project-general", "project-game", "project-storage"];
    const members = ["project-access", "project-invitations", "project-audit"];
    const assets = ["kind-package:@jolly-pixel/asset.voxel-map"];
    for (const [refused, expected] of [
      [[], { project, members, assets }],
      [["audit", "manageAccess"], { project, assets }],
      [["readSettings", "audit", "manageAccess"], undefined]
    ] as const) {
      const rights = new ProjectRights({
        ...kEveryRight,
        ...Object.fromEntries(refused.map((right) => [right, false]))
      });

      assert.deepEqual(outline(sections(rights)).project, expected, refused.join());
    }
  });

  test("names a kind package after its kinds and finds the tab holding a page", () => {
    const kindPackage = everything.find("kind-package:@jolly-pixel/asset.voxel-map");

    assert.ok(kindPackage?.kind === "kind-package");
    assert.equal(kindPackage.label, "Voxel map, Blockset");
    assert.equal(kindPackage.icon, "kind:voxelmap");
    assert.ok(everything.ids.includes("project-audit"));
    assert.equal(everything.tabHolding("editor:pixel-art")?.id, "you");
    assert.equal(everything.tabHolding("project-audit")?.id, "project");
  });

  test("gives every page an icon and keeps single-column pages narrow", () => {
    const pages = [...everything];

    assert.deepEqual(pages.filter(({ icon }) => icon === undefined), []);
    assert.deepEqual(
      pages.filter(({ wide }) => wide !== true).map(({ id }) => id),
      ["account", "access-keys", "kind-package:@jolly-pixel/asset.voxel-map"]
    );
  });

  test("counts the pending access requests on Invitations only", () => {
    const roster = {
      requests: ["ada", "bob"].map((username) => {
        return {
          id: username,
          username
        };
      })
    };

    assert.deepEqual(
      [...everything]
        .map((section) => [section.id, section.pending?.(roster) ?? 0])
        .filter(([, count]) => count !== 0),
      [["project-invitations", 2]]
    );
  });
});
