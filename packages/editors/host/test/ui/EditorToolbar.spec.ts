// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setTimeout } from "node:timers/promises";

// Import Third-party Dependencies
import {
  CATALOG_RESTORE,
  CATALOG_UNTAG
} from "@jolly-pixel/asset-server/client";
import {
  CapabilityTable,
  defineCapabilities
} from "@jolly-pixel/network/client";
import { FakeRoom } from "@jolly-pixel/network/testing";
import { Emitter } from "@openally/emitt";
import type { Button } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { ConnectionStatus } from "#src/connection/ConnectionStatus.ts";
import { AssetLeases } from "#src/lease/AssetLeases.ts";
import { EditorAccess } from "#src/session/EditorAccess.ts";
import type { AssetSwitcher } from "#src/ui/AssetSwitcher.ts";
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
import {
  find,
  fire
} from "../helpers/ui/elements.ts";
import {
  fakeTargets,
  mountToolbar
} from "../helpers/ui/toolbar.ts";

// CONSTANTS
const kTextTable = new CapabilityTable(defineCapabilities<"edited">()([
  {
    name: "text",
    label: "Text",
    events: ["edited"]
  }
]));

function viewControls(): HTMLElement {
  const controls = document.createElement("div");
  controls.slot = "view";

  return controls;
}

describe("EditorToolbar", () => {
  afterEach(() => document.body.replaceChildren());

  test("hides itself until its view slot holds the editor's controls", async() => {
    const element = await mountToolbar();
    const view = find(element, ".view");
    const controls = viewControls();
    assert.ok(element.hasAttribute("empty"));

    for (const held of [true, false]) {
      if (held) {
        element.append(controls);
      }
      else {
        controls.remove();
      }
      await setTimeout();
      await element.updateComplete;

      assert.equal(element.hasAttribute("empty"), !held);
      assert.equal(view.hidden, !held);
    }
  });

  test("shows view controls slotted before it connects", async() => {
    const element = document.createElement("jolly-editor-toolbar");
    const controls = viewControls();
    element.append(controls);
    document.body.append(element);
    await element.updateComplete;

    assert.equal(element.hasAttribute("empty"), false);
    assert.deepEqual(find<HTMLSlotElement>(element, "slot[name=view]").assignedElements(), [controls]);
  });

  test("shows Offline while the server is unreachable, and says when changes wait", async() => {
    const client = Object.assign(
      new Emitter<{ ready: () => void; disconnected: () => void; }>(),
      { ready: true }
    );
    const changes = new AssetLeases({
      rooms: new FakeClient(),
      records: {
        record: (assetId) => record(assetId, "pixelart")
      }
    });
    const kind = fakeDocumentKind("pixelart");
    const element = await mountToolbar({
      connectionStatus: new ConnectionStatus({ client, changes })
    });
    assert.ok(element.hasAttribute("empty"));

    client.emit("disconnected");
    await element.updateComplete;
    assert.ok(!element.hasAttribute("empty"));
    assert.equal(find(element, ".offline").title, "Reconnecting to the server");

    changes.open(kind, "tex");
    kind.documents[0].changes.edit();
    await element.updateComplete;
    assert.match(find(element, ".offline").title, /kept in this browser/);

    client.emit("ready");
    await element.updateComplete;
    assert.ok(element.hasAttribute("empty"));
    assert.equal(element.renderRoot.querySelector(".offline"), null);
  });

  test("shows View only while the role cannot write the target", async(t) => {
    const room = new FakeRoom({ id: "target" });
    room.right = "read";
    const access = new EditorAccess({
      target: room,
      notifications: { notify: () => assert.fail("no refusal expected") }
    });
    t.after(() => access.dispose());
    const element = await mountToolbar({ access });
    assert.ok(element.hasAttribute("empty"));

    access.target(kTextTable);
    await element.updateComplete;
    assert.ok(!element.hasAttribute("empty"));
    assert.equal(find(element, ".view-only").textContent, "View only");

    room.right = "write";
    room.emit("rights");
    await element.updateComplete;
    assert.ok(element.hasAttribute("empty"));
    assert.equal(element.renderRoot.querySelector(".view-only"), null);
  });

  test("the switcher lists the assets of the editor's kind, renames too, and opens the pick", async() => {
    const { targets, catalog, navigator } = fakeTargets([
      record("forest", "voxelmap"),
      record("cave", "voxelmap"),
      record("hero", "voxelmodel")
    ]);
    const element = await mountToolbar({ targets });
    const switcher = find<AssetSwitcher>(element, "jolly-editor-asset-switcher");
    assert.ok(!element.hasAttribute("empty"));
    assert.equal(switcher.current, "forest");
    assert.deepEqual(switcher.choices.map(({ label }) => label), ["cave", "forest"]);

    await catalog.rename("cave", "maps/grotto.voxelmap");
    await element.updateComplete;
    assert.deepEqual(switcher.choices.map(({ label }) => label), ["forest", "maps/grotto"]);

    fire(switcher, "jolly-change", { value: "cave" });
    assert.deepEqual(navigator.navigations, [{ target: "cave", tag: null }]);
  });

  test("History views the picked version, and saves a new one", async() => {
    const { catalog, navigator, tags } = fakeTags({
      newTag: {
        name: "v2",
        message: ""
      }
    });
    catalog.stored = [assetTag("v1", 2)];
    const element = await mountToolbar({ tags });
    const history = find<VersionHistory>(element, "jolly-editor-version-history");
    assert.ok(!element.hasAttribute("viewing"));
    assert.deepEqual(history.entries.map(({ name }) => name), [null, "v1"]);

    fire(history, "jolly-change", { value: "v1" });
    fire(history, "jolly-save");
    await setTimeout();

    assert.deepEqual(navigator.navigations, [{ target: TAGGED_ASSET_ID, tag: "v1" }]);
    assert.deepEqual(catalog.calls, [`tag ${TAGGED_ASSET_ID} v2 -`]);
  });

  test("a viewed version turns the bar into a read-only banner whose actions follow the rights", async(t) => {
    const { catalog, navigator, tags } = fakeTags({ viewing: "v1" });
    catalog.stored = [
      {
        ...assetTag("v1", 2),
        message: "before lighting"
      }
    ];
    t.mock.method(catalog, "restore", async() => {
      return {
        restored: true,
        missing: [{ id: "stone", kind: "pixelart" }]
      };
    });
    const element = await mountToolbar({ tags });
    const banner = find(element, "jolly-editor-version-banner");
    const [back, restore, remove] = ["#back-to-current", "#restore-version", "#delete-version"]
      .map((selector) => find<Button>(banner, selector));

    assert.ok(element.hasAttribute("viewing"));
    assert.equal(element.renderRoot.querySelector("jolly-editor-version-history"), null);
    assert.equal(find(banner, ".read-only").textContent, "Read-only");
    assert.equal(find(banner, ".tag").textContent, "v1");
    assert.match(find(banner, ".detail").textContent ?? "", / · before lighting$/);
    assert.deepEqual([back, restore, remove].map(({ disabled }) => disabled), [false, false, false]);

    restore.click();
    await element.updateComplete;
    assert.deepEqual([back, restore, remove].map(({ disabled }) => disabled), [true, true, true]);
    await setTimeout();
    await element.updateComplete;
    assert.match(find(element, ".error").textContent ?? "", /assets are missing: stone/);

    back.click();
    await setTimeout();
    remove.click();
    await setTimeout();
    assert.deepEqual(catalog.calls, [`untag ${TAGGED_ASSET_ID} v1`]);
    assert.deepEqual(navigator.navigations[0], { target: TAGGED_ASSET_ID, tag: null });

    catalog.refuse(CATALOG_RESTORE, CATALOG_UNTAG);
    await element.updateComplete;
    assert.deepEqual([back, restore, remove].map(({ disabled }) => disabled), [false, true, true]);
  });
});
