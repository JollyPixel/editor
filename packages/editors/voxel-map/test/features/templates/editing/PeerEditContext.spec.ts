// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import { PeerMarks } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { PeerEditContext } from "../../../../src/features/templates/editing/PeerEditContext.ts";
import { TemplateDraftId } from "../../../../src/map/TemplateDraftId.ts";
import {
  EditContext,
  PresenceStore
} from "../../../../src/state/index.ts";
import { voxelRef } from "../../../helpers/mapLayers.ts";
import { peerMark } from "../../../helpers/templateEditing.ts";
import { createWorld } from "../../../helpers/voxels.ts";

describe("PeerEditContext", () => {
  test("shares the map or a template with the peers in it only, announcing each move", () => {
    const world = createWorld({ Ground: {} });
    world.addLayer("House draft", { id: "template-draft:house" });
    const context = new EditContext();
    const presence = new PresenceStore();
    const peers = new PeerEditContext({
      world,
      context,
      presence
    });
    let changes = 0;
    peers.subscribe("change", () => changes++);
    function shared(): string[] {
      return ["bob", "carol", "dan"].filter((clientId) => peers.shares(clientId));
    }

    presence.layerSelections = new PeerMarks([
      peerMark("bob", voxelRef("House draft").key),
      peerMark("carol", voxelRef("Ground").key)
    ]);
    assert.deepEqual(shared(), ["carol", "dan"]);

    context.draft = new TemplateDraftId("house");
    assert.deepEqual(shared(), ["bob"]);

    peers.dispose();
    context.draft = null;
    assert.equal(changes, 2);
  });
});
