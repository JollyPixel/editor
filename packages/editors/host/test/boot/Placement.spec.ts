// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { AssetId } from "@jolly-pixel/asset";
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import {
  Placement,
  type PlacedSession
} from "#src/boot/Placement.ts";
import type { OfflineMode } from "#src/connection/OfflineMode.ts";
import { EditorLaunch } from "#src/launch/EditorLaunch.ts";
import { LAST_OPENED_STORAGE_PREFIX } from "#src/launch/sources/LastOpenedLaunchSource.ts";
import { PageState } from "#src/mount/PageState.ts";
import type { ShellChannel } from "#src/shell/ShellChannel.ts";
import { silentLogger } from "../helpers/logs.ts";
import {
  fakeDocumentKind,
  record
} from "../helpers/rooms.ts";
import {
  FakeNavigator,
  FakeSessionCatalog
} from "../helpers/session/catalog.ts";
import { fakeConnection } from "../helpers/session/connection.ts";
import { fakeShell } from "../helpers/shell.ts";
import { resetStandalonePage } from "../helpers/standalone.ts";
import { createToolbarArchives } from "../helpers/ui/toolbar.ts";

// CONSTANTS
const kOffline: OfflineMode = {
  persistent: true,
  reset: () => Promise.resolve()
};
const kReleases: Array<() => void> = [];

function mapLaunch(
  shell: ShellChannel | null = null
): EditorLaunch {
  return new EditorLaunch(new AssetId("map"), shell);
}

function place(
  launch = mapLaunch(),
  page = new PageState()
): Placement {
  const placement = new Placement(launch, {
    page,
    logger: silentLogger()
  });
  kReleases.push(() => placement.dispose());

  return placement;
}

function placedSession(
  offline: OfflineMode | null = null
): PlacedSession {
  return {
    catalog: new FakeSessionCatalog(),
    offline,
    assets: { unsaved: false },
    connectionStatus: null,
    target: {
      record: record("map", "voxelmap"),
      room: new FakeRoom({ id: "map" })
    }
  };
}

async function guardedMap(
  shell: ShellChannel | null = null
) {
  const { connection } = await fakeConnection();
  kReleases.push(() => connection.dispose());
  const placement = place(mapLaunch(shell));
  placement.guardUnsaved(connection.assets);
  const { document } = connection.assets.open(fakeDocumentKind("voxelmap"), "map");

  return {
    placement,
    changes: document.changes
  };
}

function unload(): boolean {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);

  return event.defaultPrevented;
}

describe("Placement", () => {
  afterEach(() => {
    for (const release of kReleases.splice(0).reverse()) {
      release();
    }
    resetStandalonePage();
  });

  test("offers targets and tags of the opened asset where the page may switch between them", () => {
    const { shell } = fakeShell();
    const shared = new EditorLaunch(new AssetId("map"), null, {
      token: "token",
      socket: null
    });
    for (const [name, launch, offline, targeted, tagged] of [
      ["standalone", mapLaunch().viewing("v1"), null, true, true],
      ["shell", mapLaunch(shell), null, false, true],
      ["share link", shared, null, false, false],
      ["offline", mapLaunch(), kOffline, true, false]
    ] as const) {
      const { targets, tags } = place(launch).context({
        launch,
        session: placedSession(offline),
        navigator: new FakeNavigator(),
        own: (release) => kReleases.push(release)
      }, { archives: createToolbarArchives() }).toolbar;

      assert.deepEqual(
        [targets?.accepts, targets?.current],
        targeted ? ["voxelmap", "map"] : [undefined, undefined],
        name
      );
      assert.deepEqual(
        [tags?.assetId, tags?.viewing],
        tagged ? ["map", launch.tag] : [undefined, undefined],
        name
      );
    }
  });

  test("the toolbar stops following the catalog once the editor is unmounted", async() => {
    const launch = mapLaunch();
    const session = {
      ...placedSession(),
      catalog: new FakeSessionCatalog([record("map", "voxelmap")])
    };
    const releases: Array<() => void> = [];
    const { targets } = place(launch).context({
      launch,
      session,
      navigator: new FakeNavigator(),
      own: (release) => releases.push(release)
    }, { archives: createToolbarArchives() }).toolbar;
    let changes = 0;
    targets?.on("change", () => changes++);

    await session.catalog.rename("map", "world.voxelmap");
    assert.equal(changes, 1);
    for (const release of releases) {
      release();
    }
    await session.catalog.rename("map", "map.voxelmap");
    assert.equal(changes, 1);
  });

  test("reports unsaved to the shell at once, and saved once the documents stay settled", async(t) => {
    const { shell, posted } = fakeShell();
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { placement, changes } = await guardedMap(shell);
    posted.length = 0;

    for (const settledMs of [100, 1_000, 0]) {
      changes.edit();
      changes.acknowledge();
      t.mock.timers.tick(settledMs);
    }
    placement.dispose();
    t.mock.timers.tick(1_000);

    assert.deepEqual(posted, [true, false, true].map((unsaved) => {
      return {
        type: "jolly-unsaved",
        unsaved
      };
    }));
  });

  test("asks before unloading while unsaved, unless a studio frame holds the page", async() => {
    for (const [shell, asks] of [
      [null, true],
      [fakeShell({ framed: false }).shell, true],
      [fakeShell().shell, false]
    ] as const) {
      const { placement, changes } = await guardedMap(shell);

      assert.equal(unload(), false);
      changes.edit();
      assert.equal(unload(), asks);
      changes.acknowledge();
      assert.equal(unload(), false);

      changes.edit();
      placement.dispose();
      assert.equal(unload(), false);
    }
  });

  test("remembers an offline target for the next offline launch but not a server one", () => {
    const placement = place();

    for (const [offline, remembered] of [[null, null], [kOffline, "map"]] as const) {
      placement.rememberOpened(placedSession(offline));
      assert.equal(
        localStorage.getItem(`${LAST_OPENED_STORAGE_PREFIX}voxelmap`),
        remembered
      );
    }
  });

  test("reports the current editor state then every change to the shell until left", () => {
    const { shell, posted } = fakeShell();
    const page = new PageState();
    page.show("booting");

    const placement = place(mapLaunch(shell), page);
    page.show("ready");
    page.show("switching");
    page.show("failed");
    placement.dispose();
    page.show("ready");

    assert.deepEqual(posted, ["booting", "ready", "switching", "failed"].map((state) => {
      return {
        type: "jolly-editor-state",
        state
      };
    }));
  });

  test("draws a title bar in its own window and drops the edge insets in a studio frame, until left", () => {
    document.title = "Scene Editor";
    function frame(): string[] {
      const style = getComputedStyle(document.documentElement);

      return [
        document.querySelector("jolly-title-bar")?.textContent ?? "",
        ...["--jolly-edge-top", "--jolly-edge-start", "--jolly-edge-end"]
          .map((name) => style.getPropertyValue(name).trim())
      ];
    }

    for (const [shell, expected] of [
      [null, ["", "", "", ""]],
      [fakeShell({ framed: false }).shell, ["Scene Editor", "", "", ""]],
      [fakeShell().shell, ["", "0px", "0px", "0px"]]
    ] as const) {
      const placement = place(mapLaunch(shell));
      assert.deepEqual(frame(), expected);
      placement.dispose();
      assert.deepEqual(frame(), ["", "", "", ""]);
    }
  });
});
