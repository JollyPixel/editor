// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  afterEach,
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import {
  TerrainDocument,
  type TerrainChange
} from "@jolly-pixel/asset.terrain/client";
import { PeerFollow } from "@jolly-pixel/editor.host";
import { FakeRoom } from "@jolly-pixel/network/testing";
import { MemoryStorageAdapter } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { mirrorView } from "#src/boot/mirrorView.ts";
import { PoiSelection } from "#src/features/poi/model/PoiSelection.ts";
import { MaterialSelection } from "#src/state/MaterialSelection.ts";
import { SculptSettings } from "#src/state/SculptSettings.ts";

interface MirrorHarness {
  room: FakeRoom;
  document: TerrainDocument;
  sculpt: SculptSettings;
  selection: MaterialSelection;
  pointsOfInterest: PoiSelection;
  storage: MemoryStorageAdapter;
  release(): void;
}

function mirrored(): MirrorHarness {
  const room = new FakeRoom();
  const document = new TerrainDocument();
  document.load({ chunks: [{ x: 0, z: 0 }] });
  const storage = new MemoryStorageAdapter();
  const sculpt = new SculptSettings(storage);
  sculpt.update({ tool: "raise", size: 8 });
  const selection = new MaterialSelection(document);
  const pointsOfInterest = new PoiSelection(document);
  const release = mirrorView({ room, document, sculpt, selection, pointsOfInterest });

  return { room, document, sculpt, selection, pointsOfInterest, storage, release };
}

afterEach(() => {
  PeerFollow.page.personId = null;
});

describe("mirrorView", () => {
  test("shares the local tool and material", () => {
    const { room, sculpt, selection, release } = mirrored();

    sculpt.update({ tool: "paint" });
    release();

    assert.deepEqual(room.presencePatches.at(-1)?.mirror, {
      tool: "paint",
      size: 8,
      material: selection.selected,
      pointOfInterest: null
    });
  });

  test("takes the followed person's tool, then gives back the local one", () => {
    const { room, sculpt, selection, release } = mirrored();
    const material = selection.selected;
    room.addPeer("client-7", {
      profile: { username: "Ada", peerId: "ada" },
      presence: { mirror: { tool: "holes", size: 8, material: "gone" } }
    });

    PeerFollow.page.personId = "ada";
    const adopted = sculpt.options.tool;
    PeerFollow.page.personId = null;
    release();

    assert.equal(adopted, "holes");
    assert.equal(sculpt.options.tool, "raise");
    assert.equal(selection.selected, material);
  });

  test("takes the followed person's material once the terrain holds it", () => {
    const { room, document, selection, release } = mirrored();
    const theirs = new TerrainDocument();
    theirs.load({ chunks: [{ x: 0, z: 0 }] });
    const added: TerrainChange[] = [];
    theirs.subscribe("change", (change) => added.push(change));
    const material = theirs.addMaterial();
    room.addPeer("client-7", {
      profile: { username: "Ada", peerId: "ada" },
      presence: { mirror: { tool: "paint", size: 8, material } }
    });
    PeerFollow.page.personId = "ada";
    const skipped = selection.selected;

    for (const change of added) {
      document.applyRemote(change.command);
    }
    release();

    assert.notEqual(skipped, material);
    assert.equal(selection.selected, material);
  });

  test("takes their brush size without storing it", () => {
    const { room, sculpt, storage, release } = mirrored();
    const stored = storage.get("terrain:sculpt");
    room.addPeer("client-7", {
      profile: { username: "Ada", peerId: "ada" },
      presence: { mirror: { tool: "paint", size: 20, material: null } }
    });

    PeerFollow.page.personId = "ada";
    const adopted = sculpt.options.size;
    const whileFollowing = storage.get("terrain:sculpt");
    PeerFollow.page.personId = null;
    release();

    assert.equal(adopted, 20);
    assert.equal(whileFollowing, stored);
    assert.equal(sculpt.options.size, 8);
  });

  test("ignores a view naming an unknown tool", () => {
    const { room, sculpt, release } = mirrored();
    room.addPeer("client-7", {
      profile: { username: "Ada", peerId: "ada" },
      presence: { mirror: { tool: "laser", material: null } }
    });

    PeerFollow.page.personId = "ada";
    release();

    assert.equal(sculpt.options.tool, "raise");
  });
});
