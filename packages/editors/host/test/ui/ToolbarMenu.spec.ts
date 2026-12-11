// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  Lantern,
  Tour,
  Welcome
} from "@jolly-pixel/lantern";
import {
  MemoryStorageAdapter,
  type MenuEntry
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import {
  ToolbarMenu,
  type ToolbarAction,
  type ToolbarMenuSources
} from "#src/ui/ToolbarMenu.ts";
import { EditorTargets } from "#src/session/EditorTargets.ts";
import { windowShortcutLabel } from "#src/shell/windowShortcut.ts";
import { record } from "../helpers/rooms.ts";
import { createToolbarArchives } from "../helpers/session/archives.ts";
import {
  FakeNavigator,
  FakeSessionCatalog
} from "../helpers/session/catalog.ts";

function tour(
  id: string
): Tour {
  return new Tour({
    id,
    version: 1,
    title: `Tour ${id}`,
    steps: [
      {
        id: "welcome",
        title: "Welcome",
        body: ""
      }
    ]
  });
}

function emptyLantern(): Lantern {
  return new Lantern({ storage: new MemoryStorageAdapter() });
}

function targets(): EditorTargets {
  return new EditorTargets({
    catalog: new FakeSessionCatalog([record("forest", "voxelmap")]),
    accepts: "voxelmap",
    current: "forest",
    navigator: new FakeNavigator()
  });
}

function buildMenu(
  sources: Partial<ToolbarMenuSources>
): ToolbarMenu {
  const menu = ToolbarMenu.from({
    targets: null,
    archives: createToolbarArchives({ canImport: false }),
    lantern: emptyLantern(),
    shell: null,
    ...sources
  });
  assert.ok(menu !== null);

  return menu;
}

function ids(
  entries: readonly MenuEntry<ToolbarAction>[]
): string[] {
  return entries.map((entry) => (entry === "separator" ? entry : entry.id));
}

describe("ToolbarMenu", () => {
  test("is null without assets, tours or a shell", () => {
    const menu = ToolbarMenu.from({
      targets: null,
      archives: createToolbarArchives(),
      lantern: emptyLantern(),
      shell: null
    });

    assert.equal(menu, null);
  });

  test("puts the window and tours above the asset actions", () => {
    const lantern = emptyLantern();
    lantern.register(tour("basics"));
    const menu = buildMenu({
      targets: targets(),
      lantern,
      shell: {
        framed: true,
        toggleWindow: () => undefined
      }
    });

    assert.deepEqual(ids(menu.entries), [
      "window",
      "tours",
      "separator",
      "rename",
      "export",
      "separator",
      "delete"
    ]);
  });

  for (const [framed, icon, label] of [
    [true, "pop-out", "Open in new window"],
    [false, "pop-in", "Move back to the studio"]
  ] as const) {
    test(`offers "${label}" with its shortcut and asks the shell to toggle`, async() => {
      let toggles = 0;
      const menu = buildMenu({
        shell: {
          framed,
          toggleWindow: () => {
            toggles += 1;
          }
        }
      });

      await menu.run("window");

      assert.deepEqual(menu.entries, [
        {
          id: "window",
          label,
          icon,
          shortcut: windowShortcutLabel()
        }
      ]);
      assert.equal(toggles, 1);
    });
  }

  test("lists tours in a submenu, checks the ones taken and starts the picked one", async() => {
    const lantern = emptyLantern();
    const basics = tour("basics");
    lantern.register(basics);
    lantern.register(tour("brushes"));
    lantern.seen.record(basics);
    const menu = buildMenu({ lantern });

    await menu.run("tour:brushes");

    assert.deepEqual(menu.entries, [
      {
        id: "tours",
        label: "Tours",
        icon: "help",
        items: [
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
    assert.equal(lantern.current?.tour.id, "brushes");
  });

  test("puts the welcome above the tours and shows it", async() => {
    const welcomes: string[] = [];
    const lantern = new Lantern({
      storage: new MemoryStorageAdapter(),
      autoStart: false,
      presentWelcome: (welcome) => {
        welcomes.push(welcome.id);

        return Promise.resolve(null);
      }
    });
    const basics = tour("basics");
    lantern.register(basics);
    lantern.greet(new Welcome({
      id: "editor.welcome",
      version: 1,
      title: "Welcome",
      body: "",
      paths: [
        {
          id: "quick",
          title: "Quick",
          body: "",
          tours: [basics]
        }
      ]
    }));
    const menu = buildMenu({ lantern });

    await menu.run("lantern:welcome");

    const [tours] = menu.entries;
    assert.ok(tours !== "separator" && tours.items !== undefined);
    assert.deepEqual(ids(tours.items.slice(0, 2)), ["lantern:welcome", "separator"]);
    assert.equal(lantern.current, null);
    assert.deepEqual(welcomes, ["editor.welcome"]);
  });

  test("runs an asset action through the asset menu", async() => {
    const archives = createToolbarArchives();
    const menu = buildMenu({
      targets: targets(),
      archives
    });

    await menu.run("export");

    assert.deepEqual(archives.calls, ["download"]);
  });
});
