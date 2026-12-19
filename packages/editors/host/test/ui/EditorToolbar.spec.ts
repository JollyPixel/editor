// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setTimeout } from "node:timers/promises";

// Import Third-party Dependencies
import { Emitter } from "@openally/emitt";
import { Lantern } from "@jolly-pixel/lantern";
import {
  MemoryStorageAdapter,
  type Button
} from "@jolly-pixel/ui";
import {
  CapabilityTable,
  defineCapabilities
} from "@jolly-pixel/network/client";
import {
  CATALOG_RESTORE,
  CATALOG_UNTAG
} from "@jolly-pixel/asset-server/client";
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import { EditorToolbarSources } from "#src/ui/EditorToolbarSources.ts";
import { ConnectionStatus } from "#src/connection/ConnectionStatus.ts";
import { AssetLeases } from "#src/lease/AssetLeases.ts";
import { EditorAccess } from "#src/session/EditorAccess.ts";
import type { VersionHistory } from "#src/ui/VersionHistory.ts";
import {
  FakeClient,
  fakeDocumentKind,
  record
} from "../helpers/rooms.ts";
import {
  TAGGED_ASSET_ID,
  assetTag,
  fakeTags
} from "../helpers/session/catalog.ts";
import { createToolbarArchives } from "../helpers/session/archives.ts";
import {
  mountToolbar as mount,
  pick,
  query,
  queryBanner
} from "../helpers/ui/toolbar.ts";

// CONSTANTS
const kTextTable = new CapabilityTable(defineCapabilities<"edited">()([
  {
    name: "text",
    label: "Text",
    events: ["edited"]
  }
]));

describe("EditorToolbar", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  test("hides itself when the session offers neither targets nor tags", async() => {
    const element = await mount(null, null);

    assert.ok(element.hasAttribute("empty"));
  });

  test("stays shown while its view slot holds the editor's controls", async() => {
    const element = await mount(null, null);
    const controls = document.createElement("div");
    controls.slot = "view";

    element.append(controls);
    await setTimeout();
    await element.updateComplete;

    assert.equal(element.hasAttribute("empty"), false);
    const view = query(element, ".view");
    assert.ok(view);
    assert.equal(view.hidden, false);

    controls.remove();
    await setTimeout();
    await element.updateComplete;

    assert.ok(element.hasAttribute("empty"));
    assert.ok(view.hidden);
  });

  test("shows view controls slotted before it connects", async() => {
    const element = document.createElement("jolly-editor-toolbar");
    const controls = document.createElement("div");
    controls.slot = "view";
    element.append(controls);
    document.body.append(element);
    await element.updateComplete;

    assert.equal(element.hasAttribute("empty"), false);
    const slot = query<HTMLSlotElement>(element, "slot[name=\"view\"]");
    assert.ok(slot);
    assert.deepEqual(
      slot.assignedElements(),
      [controls]
    );
  });

  test("shows Offline while the server is unreachable, and says when changes wait", async() => {
    const client = Object.assign(
      new Emitter<{ ready: () => void; disconnected: () => void; }>(),
      { ready: true }
    );
    const assets = new AssetLeases({
      rooms: new FakeClient(),
      records: {
        record: (assetId) => record(assetId, "pixelart")
      }
    });
    const kind = fakeDocumentKind("pixelart");
    const element = document.createElement("jolly-editor-toolbar");
    element.sources = new EditorToolbarSources({
      targets: null,
      tags: null,
      archives: createToolbarArchives(),
      connectionStatus: new ConnectionStatus({ client, changes: assets }),
      lantern: new Lantern({ storage: new MemoryStorageAdapter() })
    });
    document.body.append(element);
    await element.updateComplete;
    assert.ok(element.hasAttribute("empty"));

    client.emit("disconnected");
    await element.updateComplete;
    assert.ok(!element.hasAttribute("empty"));
    assert.equal(query(element, ".offline")?.title, "Reconnecting to the server");

    assets.open(kind, "tex");
    kind.documents[0].changes.edit();
    await element.updateComplete;
    assert.match(query(element, ".offline")?.title ?? "", /kept in this browser/);

    client.emit("ready");
    await element.updateComplete;
    assert.equal(query(element, ".offline"), null);
    assert.ok(element.hasAttribute("empty"));
  });

  test("shows View only while the role cannot write the target, and hides it once it can", async() => {
    const room = new FakeRoom({ id: "target" });
    room.right = "read";
    const access = new EditorAccess({
      target: room,
      notifications: { notify: () => assert.fail("no refusal expected") }
    });
    const element = document.createElement("jolly-editor-toolbar");
    element.sources = new EditorToolbarSources({
      targets: null,
      tags: null,
      archives: createToolbarArchives(),
      access,
      lantern: new Lantern({ storage: new MemoryStorageAdapter() })
    });
    document.body.append(element);
    await element.updateComplete;
    assert.ok(element.hasAttribute("empty"));

    access.target(kTextTable);
    await element.updateComplete;
    assert.ok(!element.hasAttribute("empty"));
    assert.equal(query(element, ".view-only")?.textContent, "View only");

    room.right = "write";
    room.emit("rights");
    await element.updateComplete;
    assert.equal(query(element, ".view-only"), null);
    assert.ok(element.hasAttribute("empty"));
    access.dispose();
  });

  test("gives History the current version, tags and restore points, and views the pick", async() => {
    const { catalog, navigator, tags } = fakeTags();
    catalog.stored = [assetTag("v1", 2), assetTag("restore/4", 4)];
    const element = await mount(null, tags);
    const history = query<VersionHistory>(element, "jolly-editor-version-history");
    assert.ok(history);

    pick(history, "v1");

    assert.deepEqual(
      history.entries.map((entry) => entry.name),
      [null, "v1", "restore/4"]
    );
    assert.ok(!element.hasAttribute("viewing"));
    assert.deepEqual(navigator.navigations, [
      {
        target: TAGGED_ASSET_ID,
        tag: "v1"
      }
    ]);
  });

  test("Save version in History asks for a new tag and creates it", async() => {
    const { catalog, tags } = fakeTags({
      newTag: {
        name: "v2",
        message: ""
      }
    });
    const element = await mount(null, tags);

    const history = query(element, "jolly-editor-version-history");
    assert.ok(history);
    history.dispatchEvent(new CustomEvent("jolly-save"));
    await setTimeout();

    assert.deepEqual(catalog.calls, [`tag ${TAGGED_ASSET_ID} v2 -`]);
  });

  test("a viewed version turns the bar into a read-only banner that leads back", async() => {
    const { navigator, tags } = fakeTags({ viewing: "v1" });
    const element = await mount(null, tags);

    const banner = queryBanner(element, "#back-to-current");
    assert.ok(banner);
    banner.click();

    assert.ok(element.hasAttribute("viewing"));
    assert.equal(query(element, "jolly-editor-version-history"), null);
    assert.equal(queryBanner(element, ".read-only")?.textContent, "Read-only");
    assert.equal(queryBanner(element, ".tag")?.textContent, "v1");
    assert.deepEqual(navigator.navigations, [
      {
        target: TAGGED_ASSET_ID,
        tag: null
      }
    ]);
  });

  test("version buttons follow the role's tag rights", async() => {
    const { catalog, tags } = fakeTags({ viewing: "v1" });
    const element = await mount(null, tags);
    function disabled(
      selector: string
    ): boolean {
      const banner = queryBanner<Button>(element, selector);
      assert.ok(banner);

      return banner.disabled;
    }

    catalog.refuse(CATALOG_RESTORE, CATALOG_UNTAG);
    await element.updateComplete;
    const refused = [disabled("#restore-version"), disabled("#delete-version")];
    catalog.allow();
    await element.updateComplete;

    assert.deepEqual(refused, [true, true]);
    assert.deepEqual(
      [disabled("#restore-version"), disabled("#delete-version")],
      [false, false]
    );
  });
});
