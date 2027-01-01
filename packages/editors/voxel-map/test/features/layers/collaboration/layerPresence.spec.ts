// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import { FakeRoom } from "@jolly-pixel/network/testing";
import { PeopleFilter } from "@jolly-pixel/ui/network";

// Import Internal Dependencies
import { trackLayerPresence } from "../../../../src/features/layers/collaboration/layerPresence.ts";
import {
  PresenceStore,
  SelectionStore
} from "../../../../src/state/index.ts";

describe("trackLayerPresence", () => {
  test("hides the layers of hidden people from the shown selections only", () => {
    const room = new FakeRoom();
    const presence = new PresenceStore();
    const people = new PeopleFilter();
    const release = trackLayerPresence({
      room: room as never,
      selection: new SelectionStore(),
      presence,
      people
    });
    const published: string[][] = [];
    presence.subscribe(
      "shownLayerSelectionsChange",
      (selections) => published.push([...selections.keys()])
    );
    let changes = 0;
    room.addPeer("bob", {
      presence: { layer: "ground" }
    });
    presence.subscribe("layerSelectionsChange", () => changes++);

    people.shown = "nobody";
    assert.deepEqual([...presence.shownLayerSelections.keys()], []);
    assert.deepEqual([...presence.layerSelections.keys()], ["ground"]);

    people.shown = "everyone";
    assert.deepEqual(published, [["ground"], [], ["ground"]]);
    assert.equal(changes, 0);

    release();
    published.length = 0;
    people.shown = "nobody";
    assert.deepEqual(published, []);
  });
});
