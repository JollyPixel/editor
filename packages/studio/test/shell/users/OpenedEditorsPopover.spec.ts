// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CatalogPresence } from "../../../src/catalog/CatalogPresence.ts";
import { OpenedEditorsPopover } from "../../../src/shell/users/OpenedEditorsPopover.ts";
import { FakeTreeCatalog } from "../../helpers/assetTree.ts";
import {
  MAP_RECORD,
  TREE_KINDS
} from "../../helpers/assetTreeView.ts";
import { ChatRoom } from "../../helpers/chatRoom.ts";
import {
  mount,
  readText
} from "../../helpers/elements.ts";

describe("OpenedEditorsPopover", () => {
  test("lists what a person has open, to join them there or watch as them", async() => {
    const room = new ChatRoom();
    using presence = new CatalogPresence(room);
    using popover = await mount(Object.assign(new OpenedEditorsPopover(), {
      source: {
        catalog: new FakeTreeCatalog([MAP_RECORD]),
        kinds: TREE_KINDS,
        presence
      }
    }));
    const asked: unknown[] = [];
    popover.element.addEventListener("asset-open", ({ detail }) => asked.push(detail));
    popover.element.addEventListener("in-eye-start", (event) => asked.push(event.type));
    await popover.element.show({
      personId: "bob",
      name: "Bob",
      anchor: {
        top: 0,
        bottom: 0,
        left: 0,
        right: 0
      }
    });
    assert.equal(popover.text(".note"), "No editor open");

    room.shows("bob-1", MAP_RECORD.id, { open: [MAP_RECORD.id, "hidden-1", "hidden-2"] });
    await popover.element.updateComplete;
    assert.equal(popover.all("li").length, 1);
    assert.match(popover.text("li"), /Editing Join/);
    assert.deepEqual(popover.all(".note").map(readText), ["2 assets you can't open"]);

    await popover.click("li jolly-button");
    await popover.click(".top jolly-button");
    assert.deepEqual(asked, [{ assetId: MAP_RECORD.id, joinPeer: "bob" }, "in-eye-start"]);
  });
});
