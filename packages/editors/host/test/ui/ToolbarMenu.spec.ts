// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  CATALOG_DELETE,
  CATALOG_RENAME
} from "@jolly-pixel/asset-server/client";

// Import Internal Dependencies
import {
  ToolbarMenu,
  type ToolbarAction,
  type ToolbarMenuSources
} from "#src/ui/ToolbarMenu.ts";
import { windowShortcutLabel } from "#src/shell/windowShortcut.ts";
import { record } from "../helpers/rooms.ts";
import {
  createLantern,
  tour,
  welcome
} from "../helpers/ui/lantern.ts";
import {
  createToolbarArchives,
  fakeTargets
} from "../helpers/ui/toolbar.ts";

// CONSTANTS
const kForest = record("forest", "voxelmap");
const kCave = record("cave", "voxelmap");

function buildMenu(
  sources: Partial<ToolbarMenuSources>
): ToolbarMenu | null {
  return ToolbarMenu.from({
    targets: null,
    archives: createToolbarArchives(),
    lantern: createLantern().lantern,
    shell: null,
    ...sources
  });
}

function entryIds(
  sources: Partial<ToolbarMenuSources>
): string[] | undefined {
  return buildMenu(sources)?.entries.map(
    (entry) => (entry === "separator" ? "-" : `${entry.id}${entry.disabled ? " off" : ""}`)
  );
}

describe("ToolbarMenu", () => {
  test("puts the window and tours above the asset actions the session allows", () => {
    const refused = fakeTargets([kForest, kCave]);
    refused.catalog.refuse(CATALOG_RENAME, CATALOG_DELETE);
    const shell = {
      framed: true,
      toggleWindow: () => undefined
    };

    assert.equal(buildMenu({}), null);
    for (const [sources, expected] of [
      [
        {
          shell,
          lantern: createLantern(tour("basics")).lantern,
          targets: fakeTargets([kForest]).targets
        },
        ["window", "tours", "-", "rename", "export", "-", "delete off"]
      ],
      [
        {
          targets: fakeTargets([kForest, kCave]).targets,
          archives: createToolbarArchives({
            canImport: true,
            canReset: true
          })
        },
        ["rename", "export", "import", "-", "delete", "reset"]
      ],
      [{ targets: refused.targets }, ["rename off", "export", "-", "delete off"]]
    ] as const) {
      assert.deepEqual(entryIds(sources), expected);
    }
  });

  test("runs the picked action", async(t) => {
    const archives = createToolbarArchives();
    const { targets } = fakeTargets([kForest]);
    t.mock.method(targets, "renameCurrent", async() => void archives.calls.push("rename"));
    t.mock.method(targets, "removeCurrent", async() => void archives.calls.push("remove"));
    const menu = buildMenu({
      targets,
      archives,
      shell: {
        framed: true,
        toggleWindow: () => archives.calls.push("window")
      }
    });

    const actions: Record<string, ToolbarAction> = {
      window: "window",
      rename: "rename",
      download: "export",
      "download stone": "dependency:stone",
      import: "import",
      remove: "delete",
      reset: "reset"
    };
    for (const action of Object.values(actions)) {
      await menu?.run(action);
    }

    assert.deepEqual(archives.calls, Object.keys(actions));
  });

  test("names the window action after where it leads", () => {
    for (const [framed, icon, label] of [
      [true, "pop-out", "Open in new window"],
      [false, "pop-in", "Move back to the studio"]
    ] as const) {
      const menu = buildMenu({
        shell: {
          framed,
          toggleWindow: () => undefined
        }
      });

      assert.deepEqual(menu?.entries, [
        {
          id: "window",
          label,
          icon,
          shortcut: windowShortcutLabel()
        }
      ]);
    }
  });

  test("offers each dependency for export in a submenu", () => {
    const menu = buildMenu({
      targets: fakeTargets([kForest]).targets,
      archives: createToolbarArchives({
        dependencies: [
          {
            ...record("stone", "blockset"),
            path: "blocksets/stone.blockset.json"
          }
        ]
      })
    });

    assert.deepEqual(menu?.entries[2], {
      id: "dependencies",
      label: "Export dependency",
      icon: "asset-export",
      items: [
        {
          id: "dependency:stone",
          label: "blocksets/stone"
        }
      ]
    });
  });

  test("lists the welcome and the tours, checks the ones taken and starts the picked one", async() => {
    const basics = tour("basics");
    const { lantern, shown } = createLantern(basics, tour("brushes"));
    lantern.greet(welcome());
    lantern.seen.record(basics);
    const menu = buildMenu({ lantern });

    assert.deepEqual(menu?.entries, [
      {
        id: "tours",
        label: "Tours",
        icon: "help",
        items: [
          {
            id: "lantern:welcome",
            label: "Welcome…"
          },
          "separator",
          {
            id: "tour:basics",
            label: "Tour basics",
            icon: "check"
          },
          {
            id: "tour:brushes",
            label: "Tour brushes"
          }
        ]
      }
    ]);

    await menu?.run("lantern:welcome");
    assert.deepEqual(shown, ["editor.welcome"]);
    await menu?.run("tour:brushes");
    assert.equal(lantern.current?.tour.id, "brushes");
  });
});
