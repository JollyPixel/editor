// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { AssetId } from "@jolly-pixel/asset";

// Import Internal Dependencies
import {
  Placement,
  type PlacedSession
} from "#src/boot/Placement.ts";
import { readDebugLogger } from "#src/debug/readDebugLogger.ts";
import { EditorLaunch } from "#src/launch/EditorLaunch.ts";
import { parseFrameMessage } from "#src/shell/protocol.ts";
import type { ShellChannel } from "#src/shell/ShellChannel.ts";
import { PageState } from "#src/mount/PageState.ts";
import type { OfflineMode } from "#src/connection/OfflineMode.ts";
import { LAST_OPENED_STORAGE_PREFIX } from "#src/launch/sources/LastOpenedLaunchSource.ts";
import {
  FakeRoom,
  fakeDocumentKind,
  record
} from "../helpers/rooms.ts";
import { createToolbarArchives } from "../helpers/session/archives.ts";
import {
  FakeNavigator,
  FakeSessionCatalog
} from "../helpers/session/catalog.ts";
import { fakeConnection } from "../helpers/session/connection.ts";
import { shellChannel } from "../helpers/shell.ts";
import { resetStandalonePage } from "../helpers/standalone.ts";

// CONSTANTS
const kShell = shellChannel();
const kOffline: OfflineMode = {
  persistent: true,
  reset: () => Promise.resolve()
};

const kReleases: Array<() => void> = [];

function place(
  launch: EditorLaunch,
  page = new PageState()
): Placement {
  const placement = new Placement(launch, {
    page,
    logger: readDebugLogger()
  });
  kReleases.push(() => placement.dispose());

  return placement;
}

function leaveAll(): void {
  for (const release of kReleases.splice(0).reverse()) {
    release();
  }
  resetStandalonePage();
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
      room: new FakeRoom("map")
    }
  };
}

function toolbar(
  launch: EditorLaunch,
  offline: OfflineMode | null = null
) {
  return place(launch).context({
    launch,
    session: placedSession(offline),
    navigator: new FakeNavigator(),
    own: (release) => kReleases.push(release)
  }, createToolbarArchives()).toolbar;
}

function unload(): boolean {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);

  return event.defaultPrevented;
}

describe("Placement toolbar", () => {
  afterEach(leaveAll);

  test("a standalone page switches between targets of its kind and views the launch tag", () => {
    const { targets, tags } = toolbar(
      new EditorLaunch(new AssetId("map")).viewing("v1")
    );

    assert.equal(targets?.accepts, "voxelmap");
    assert.equal(targets?.current, "map");
    assert.equal(tags?.assetId, "map");
    assert.equal(tags?.viewing, "v1");
  });

  for (const { title, launch, offline, hasTargets, hasTags } of [
    {
      title: "a shell picks the target itself but offers tags",
      launch: new EditorLaunch(new AssetId("map"), kShell),
      offline: null,
      hasTargets: false,
      hasTags: true
    },
    {
      title: "a share link offers neither",
      launch: new EditorLaunch(new AssetId("map"), null, {
        token: "token",
        socket: null
      }),
      offline: null,
      hasTargets: false,
      hasTags: false
    },
    {
      title: "offline mode offers targets but no tags",
      launch: new EditorLaunch(new AssetId("map")),
      offline: kOffline,
      hasTargets: true,
      hasTags: false
    }
  ]) {
    test(title, () => {
      const { targets, tags } = toolbar(launch, offline);

      assert.equal(targets !== null, hasTargets);
      assert.equal(tags !== null, hasTags);
    });
  }
});

describe("Placement unsaved guard", () => {
  afterEach(leaveAll);

  test("reports unsaved to the shell at once, and saved once the documents stay settled", async(t) => {
    const posted: unknown[] = [];
    const shell = shellChannel({
      port: { postMessage: (message) => posted.push(message) }
    });
    const { connection } = await fakeConnection();
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const placement = place(new EditorLaunch(new AssetId("map"), shell));
    placement.guardUnsaved(connection.assets);
    const map = connection.assets.open(fakeDocumentKind("voxelmap"), "map");

    map.document.changes.edit();
    map.document.changes.acknowledge();
    t.mock.timers.tick(100);
    map.document.changes.edit();
    map.document.changes.acknowledge();
    t.mock.timers.tick(1_000);
    map.document.changes.edit();
    map.document.changes.acknowledge();
    placement.dispose();
    t.mock.timers.tick(1_000);
    connection.dispose();

    assert.deepEqual(
      posted.filter((message) => parseFrameMessage(message)?.type === "jolly-unsaved"),
      [true, false, true].map((unsaved) => {
        return {
          type: "jolly-unsaved",
          unsaved
        };
      })
    );
  });

  test("asks before unloading while unsaved when no shell framed the page", async() => {
    const { connection } = await fakeConnection();
    const placement = place(new EditorLaunch(new AssetId("map")));
    placement.guardUnsaved(connection.assets);
    const map = connection.assets.open(fakeDocumentKind("voxelmap"), "map");

    assert.equal(unload(), false);
    map.document.changes.edit();
    assert.equal(unload(), true);
    map.document.changes.acknowledge();
    assert.equal(unload(), false);

    map.document.changes.edit();
    placement.dispose();
    assert.equal(unload(), false);
    connection.dispose();
  });

  test("asks before unloading while unsaved in its own window, not in a frame", async() => {
    async function unloadWhileUnsaved(
      shell: ShellChannel
    ): Promise<boolean> {
      const { connection } = await fakeConnection();
      const placement = place(new EditorLaunch(new AssetId("map"), shell));
      placement.guardUnsaved(connection.assets);
      connection.assets.open(fakeDocumentKind("voxelmap"), "map")
        .document.changes.edit();
      const prevented = unload();
      placement.dispose();
      connection.dispose();

      return prevented;
    }

    assert.equal(await unloadWhileUnsaved(shellChannel({ framed: false })), true);
    assert.equal(await unloadWhileUnsaved(kShell), false);
  });
});

describe("Placement opened target", () => {
  afterEach(leaveAll);

  test("remembers an offline target for the next offline launch but not a server one", () => {
    const placement = place(new EditorLaunch(new AssetId("map")));
    function remembered(): string | null {
      return localStorage.getItem(`${LAST_OPENED_STORAGE_PREFIX}voxelmap`);
    }

    placement.rememberOpened(placedSession());
    assert.equal(remembered(), null);

    placement.rememberOpened(placedSession(kOffline));
    assert.equal(remembered(), "map");
  });
});

describe("Placement state report", () => {
  afterEach(leaveAll);

  test("reports the current editor state then every change to the shell until left", () => {
    const posted: unknown[] = [];
    const shell = shellChannel({
      port: { postMessage: (message) => posted.push(message) }
    });
    const page = new PageState();
    page.show("booting");

    const placement = place(new EditorLaunch(new AssetId("map"), shell), page);
    page.show("ready");
    page.show("switching");
    page.show("failed");
    placement.dispose();
    page.show("ready");

    assert.deepEqual(
      posted.filter((message) => parseFrameMessage(message)?.type === "jolly-editor-state"),
      (["booting", "ready", "switching", "failed"] as const).map((state) => {
        return {
          type: "jolly-editor-state",
          state
        };
      })
    );
  });
});

describe("Placement window frame", () => {
  afterEach(leaveAll);

  test("draws a title bar named after the page in its own window only, until left", () => {
    document.title = "Scene Editor";
    function titleBar(): string | null {
      return document.querySelector("jolly-title-bar")?.textContent ?? null;
    }

    const framed = place(new EditorLaunch(new AssetId("map"), kShell));
    const standalone = place(new EditorLaunch(new AssetId("map")));
    assert.equal(titleBar(), null);

    const windowed = place(new EditorLaunch(
      new AssetId("map"),
      shellChannel({ framed: false })
    ));
    assert.equal(titleBar(), "Scene Editor");

    windowed.dispose();
    framed.dispose();
    standalone.dispose();
    assert.equal(titleBar(), null);
  });
});
