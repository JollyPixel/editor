// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { OPEN_ASSETS_KEY } from "@jolly-pixel/server";

// Import Internal Dependencies
import { CatalogPresence } from "../../../src/catalog/CatalogPresence.ts";
import {
  OpenedEditors,
  type OpenedEditorsSource
} from "../../../src/shell/users/OpenedEditors.ts";
import {
  PersonMenu,
  type PersonMenuHost,
  type PersonMenuSubject
} from "../../../src/shell/users/PersonMenu.ts";
import { FakeTreeCatalog } from "../../helpers/assetTree.ts";
import {
  MAP_RECORD,
  MODEL_RECORD,
  TREE_KINDS
} from "../../helpers/assetTreeView.ts";
import {
  chatRoomHarness,
  type ChatRoomHarness
} from "../../helpers/chatRoom.ts";

// CONSTANTS
const kBob: PersonMenuSubject = {
  personId: "bob",
  online: true,
  watchesViewer: false
};
const kPixelArt = {
  id: "art-1",
  kind: "pixelart",
  path: "art/hero.pixelart"
};

interface Fixture extends Disposable {
  harness: ChatRoomHarness;
  source: OpenedEditorsSource;
  bob(): OpenedEditors;
}

function fixture(): Fixture {
  const harness = chatRoomHarness("write", { username: "Ada", peerId: "ada" });
  const presence = new CatalogPresence(harness.room);
  const source: OpenedEditorsSource = {
    catalog: new FakeTreeCatalog([MAP_RECORD, MODEL_RECORD, kPixelArt]),
    kinds: TREE_KINDS,
    presence
  };

  return {
    harness,
    source,
    bob: () => new OpenedEditors(presence.people.whereabouts("bob"), source),
    [Symbol.dispose]: () => presence.dispose()
  };
}

function labels(
  menu: PersonMenu
): string[] {
  return menu.entries.map(
    ({ label, disabled = false }) => (disabled ? `(${label})` : label)
  );
}

describe("OpenedEditors", () => {
  test("lists the editors a person has open in their order, the active one marked", () => {
    using opened = fixture();
    opened.harness.addPeer("bob-1", { username: "Bob", peerId: "bob" }, {
      [OPEN_ASSETS_KEY]: {
        open: [MODEL_RECORD.id, MAP_RECORD.id],
        focused: MAP_RECORD.id
      }
    });
    opened.source.presence?.showTabs([MODEL_RECORD.id], "studio:home");

    const editors = opened.bob();

    assert.deepEqual(editors.rows, [
      {
        assetId: MODEL_RECORD.id,
        title: "hero",
        path: "maps/hero.voxelmodel.json",
        icon: TREE_KINDS.kindIcon("voxelmodel"),
        active: false,
        mine: true
      },
      {
        assetId: MAP_RECORD.id,
        title: "overworld",
        path: "maps/overworld.voxelmap.json",
        icon: TREE_KINDS.kindIcon("voxelmap"),
        active: true,
        mine: false
      }
    ]);
    assert.equal(editors.active?.assetId, MAP_RECORD.id);
    assert.equal(editors.unreadable, 0);
    assert.equal(editors.place, null);
  });

  test("counts the assets it cannot open without naming them", () => {
    using opened = fixture();
    opened.harness.addPeer("bob-1", { username: "Bob", peerId: "bob" }, {
      [OPEN_ASSETS_KEY]: {
        open: [MAP_RECORD.id, "secret-1", kPixelArt.id],
        focused: "secret-1"
      }
    });

    const editors = opened.bob();

    assert.deepEqual(editors.rows.map((row) => row.assetId), [MAP_RECORD.id]);
    assert.equal(editors.unreadable, 2);
    assert.equal(editors.active, null);
    assert.ok(editors.activeUnreadable);
  });

  test("names the page of a person who is in no editor", () => {
    using opened = fixture();
    opened.harness.addPeer("bob-1", { username: "Bob", peerId: "bob" }, {
      [OPEN_ASSETS_KEY]: {
        open: [],
        focused: null,
        place: "studio:settings"
      }
    });

    const editors = opened.bob();

    assert.deepEqual(editors.rows, []);
    assert.equal(editors.place, "Settings");
    assert.ok(!editors.activeUnreadable);
  });
});

describe("PersonMenu", () => {
  test("joins the active editor of a person who is in one", () => {
    using opened = fixture();
    opened.harness.addPeer("bob-1", { username: "Bob", peerId: "bob" }, {
      [OPEN_ASSETS_KEY]: { open: [MAP_RECORD.id], focused: MAP_RECORD.id }
    });

    const menu = new PersonMenu(kBob, opened.bob());
    const asked: string[] = [];
    const host: PersonMenuHost = {
      dispatchEvent: (event) => {
        asked.push(`${event.type} ${JSON.stringify((event as CustomEvent).detail)}`);

        return true;
      },
      showOpenedEditors: () => asked.push("opened editors")
    };
    const ran = menu.entries.map((entry) => menu.run(entry.id, host));
    const foreign = menu.run("kick", host);

    assert.deepEqual(labels(menu), [
      "Opened editors…",
      "Join active editor",
      "In-eye"
    ]);
    assert.equal(menu.joinable, MAP_RECORD.id);
    assert.deepEqual(ran, [true, true, true]);
    assert.ok(!foreign);
    assert.deepEqual(asked, [
      "opened editors",
      `asset-open {"assetId":"${MAP_RECORD.id}","joinPeer":"bob"}`,
      "in-eye-start {\"personId\":\"bob\"}"
    ]);
  });

  test("greys the join with its reason", () => {
    using opened = fixture();
    const absent = new PersonMenu(kBob, opened.bob());
    const offline = new PersonMenu({ ...kBob, online: false }, opened.bob());
    opened.harness.addPeer("bob-1", { username: "Bob", peerId: "bob" }, {
      [OPEN_ASSETS_KEY]: {
        open: [MAP_RECORD.id],
        focused: null,
        place: "studio:home"
      }
    });
    const home = new PersonMenu(kBob, opened.bob());
    opened.harness.patchPresence("bob-1", {
      [OPEN_ASSETS_KEY]: { open: ["secret-1"], focused: "secret-1" }
    });
    const secret = new PersonMenu(kBob, opened.bob());

    assert.deepEqual(labels(absent), [
      "Opened editors…",
      "(Join active editor · Not in an editor)",
      "In-eye"
    ]);
    assert.deepEqual(labels(offline), [
      "(Opened editors… · Offline)",
      "(Join active editor · Offline)",
      "(In-eye · Offline)"
    ]);
    assert.deepEqual(labels(home), [
      "Opened editors…",
      "(Join active editor · On Home)",
      "In-eye"
    ]);
    assert.deepEqual(labels(secret), [
      "Opened editors…",
      "(Join active editor · No access)",
      "In-eye"
    ]);
    assert.equal(secret.joinable, null);
  });

  test("refuses to watch someone who is watching the viewer", () => {
    using opened = fixture();

    const menu = new PersonMenu({ ...kBob, watchesViewer: true }, opened.bob());

    assert.equal(labels(menu).at(-1), "(In-eye · Is watching you)");
  });
});
