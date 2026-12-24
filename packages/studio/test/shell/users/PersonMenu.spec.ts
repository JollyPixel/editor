// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CatalogPresence } from "../../../src/catalog/CatalogPresence.ts";
import { OpenedEditors } from "../../../src/shell/users/OpenedEditors.ts";
import {
  PersonMenu,
  type PersonMenuSubject
} from "../../../src/shell/users/PersonMenu.ts";
import { record } from "../../helpers/assets.ts";
import { FakeTreeCatalog } from "../../helpers/assetTree.ts";
import {
  MAP_RECORD,
  MODEL_RECORD,
  TREE_KINDS
} from "../../helpers/assetTreeView.ts";
import { ChatRoom } from "../../helpers/chatRoom.ts";

function fixture() {
  const room = new ChatRoom();
  const presence = new CatalogPresence(room);
  const catalog = new FakeTreeCatalog([
    MAP_RECORD,
    MODEL_RECORD,
    record("art-1", "pixelart", "art/hero.pixelart")
  ]);
  function editors(): OpenedEditors {
    return new OpenedEditors(presence.people.whereabouts("bob"), {
      catalog,
      kinds: TREE_KINDS,
      presence
    });
  }

  return {
    room,
    presence,
    editors,
    menu: (subject: Partial<PersonMenuSubject> = {}) => new PersonMenu({
      personId: "bob",
      online: true,
      watchesViewer: false,
      ...subject
    }, editors()),
    [Symbol.dispose]: () => presence.dispose()
  };
}

function labels(
  menu: PersonMenu
): string[] {
  return menu.entries.map(({ label, disabled }) => (disabled ? `(${label})` : label));
}

describe("OpenedEditors", () => {
  test("lists the editors a person has open in their order, the active one marked", () => {
    using opened = fixture();
    opened.room.shows("bob", "map-1", { open: ["model-1", "map-1"] });
    opened.presence.showTabs(["model-1"], "studio:home");

    const editors = opened.editors();

    assert.deepEqual(editors.rows, [
      {
        assetId: "model-1",
        title: "hero",
        path: "maps/hero.voxelmodel.json",
        icon: "file",
        active: false,
        mine: true
      },
      {
        assetId: "map-1",
        title: "overworld",
        path: "maps/overworld.voxelmap.json",
        icon: "file",
        active: true,
        mine: false
      }
    ]);
    assert.equal(editors.active, editors.rows[1]);
    assert.deepEqual([editors.unreadable, editors.place], [0, null]);
  });

  test("counts the assets it cannot open without naming them", () => {
    using opened = fixture();
    opened.room.shows("bob", "secret-1", { open: ["map-1", "secret-1", "art-1"] });

    const editors = opened.editors();

    assert.deepEqual(editors.rows.map((row) => row.assetId), ["map-1"]);
    assert.equal(editors.unreadable, 2);
    assert.equal(editors.active, null);
    assert.equal(editors.activeUnreadable, true);
  });
});

describe("PersonMenu", () => {
  test("joins the active editor of a person who is in one", () => {
    using opened = fixture();
    opened.room.shows("bob", "map-1");
    const menu = opened.menu();
    const asked: string[] = [];
    const host = {
      dispatchEvent: (event: Event) => {
        asked.push(`${event.type} ${JSON.stringify((event as CustomEvent).detail)}`);

        return true;
      },
      showOpenedEditors: () => asked.push("opened editors")
    };

    assert.deepEqual(labels(menu), ["Opened editors…", "Join active editor", "In-eye"]);
    assert.equal(menu.joinable, "map-1");
    assert.deepEqual(
      [...menu.entries.map((entry) => entry.id), "kick"].map((id) => menu.run(id, host)),
      [true, true, true, false]
    );
    assert.deepEqual(asked, [
      "opened editors",
      "asset-open {\"assetId\":\"map-1\",\"joinPeer\":\"bob\"}",
      "in-eye-start {\"personId\":\"bob\"}"
    ]);
  });

  test("greys each entry with its reason", () => {
    using opened = fixture();
    const absent = labels(opened.menu());
    const offline = labels(opened.menu({ online: false }));
    const watching = labels(opened.menu({ watchesViewer: true }));
    opened.room.shows("bob", null, { open: ["map-1"], place: "studio:settings" });
    const settings = labels(opened.menu());
    opened.room.shows("bob", "secret-1");

    assert.deepEqual(absent, [
      "Opened editors…",
      "(Join active editor · Not in an editor)",
      "In-eye"
    ]);
    assert.deepEqual(offline, [
      "(Opened editors… · Offline)",
      "(Join active editor · Offline)",
      "(In-eye · Offline)"
    ]);
    assert.equal(watching[2], "(In-eye · Is watching you)");
    assert.equal(settings[1], "(Join active editor · On Settings)");
    assert.equal(labels(opened.menu())[1], "(Join active editor · No access)");
    assert.equal(opened.menu().joinable, null);
  });
});
