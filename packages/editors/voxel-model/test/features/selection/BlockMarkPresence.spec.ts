// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { BlockMarkPresence } from "#src/features/selection/collaboration/BlockMarkPresence.ts";
import {
  BlockSelectionStore,
  PresenceStore
} from "#src/state/index.ts";
import { createRoom } from "../../fixtures/room.ts";

test("BlockMarkPresence shares the selected and the hovered block on their own channels", () => {
  for (const [mark, key, field, other] of [
    ["select", "block", "blockSelections", "blockHovers"],
    ["hover", "blockHover", "blockHovers", "blockSelections"]
  ] as const) {
    const room = createRoom();
    const selection = new BlockSelectionStore();
    const presence = new PresenceStore();
    const marks = new BlockMarkPresence({ room, selection, presence, mark });
    room.addPeer("bob");

    selection[mark]("arm");
    assert.equal(room.presence[key], "arm", mark);
    room.patchPeerPresence("bob", { [key]: "leg" });
    assert.deepEqual(presence[field].peersAt("leg").map(({ clientId }) => clientId), ["bob"], mark);
    assert.equal(presence[other].size, 0, mark);
    room.patchPeerPresence("bob", { [key]: 3 });
    assert.equal(presence[field].size, 0, mark);

    marks.dispose();
    room.patchPeerPresence("bob", { [key]: "leg" });
    assert.equal(presence[field].size, 0, mark);
  }
});
