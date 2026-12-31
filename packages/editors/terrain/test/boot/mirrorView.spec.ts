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
  type TerrainCommand
} from "@jolly-pixel/asset.terrain/client";
import { PeerFollow } from "@jolly-pixel/ui/network";
import { FakeRoom } from "@jolly-pixel/network/testing";
import { MemoryStorageAdapter } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { mirrorView } from "#src/boot/mirrorView.ts";
import { PoiSelection } from "#src/features/poi/model/PoiSelection.ts";
import { MaterialSelection } from "#src/state/MaterialSelection.ts";
import { SculptSettings } from "#src/state/SculptSettings.ts";

function mirrorSetup() {
  const room = new FakeRoom();
  const document = new TerrainDocument();
  document.load({ chunks: [{ x: 0, z: 0 }] });
  const storage = new MemoryStorageAdapter();
  const sculpt = new SculptSettings(storage);
  sculpt.update({ tool: "raise", size: 8 });
  const selection = new MaterialSelection(document);
  const pointsOfInterest = new PoiSelection(document);
  const release = mirrorView({ room, document, sculpt, selection, pointsOfInterest });

  return {
    room,
    document,
    sculpt,
    selection,
    pointsOfInterest,
    release,
    stored: () => storage.get("terrain:sculpt"),
    view: () => {
      return {
        tool: sculpt.options.tool,
        size: sculpt.options.size,
        material: selection.selected,
        pointOfInterest: pointsOfInterest.selected
      };
    },
    follow: (mirror: unknown) => {
      room.addPeer("client-7", {
        profile: { username: "Ada", peerId: "ada" },
        presence: { mirror }
      });
      PeerFollow.page.personId = "ada";
    }
  };
}

afterEach(() => {
  PeerFollow.page.personId = null;
});

describe("mirrorView", () => {
  test("shares each change of the local tool, material and point of interest until released", () => {
    const { room, document, sculpt, selection, pointsOfInterest, release, view } = mirrorSetup();
    const material = document.addMaterial();
    const point = document.addPointOfInterest();
    assert.ok(material !== null);

    for (const change of [
      () => sculpt.update({ tool: "paint" }),
      () => selection.select(material),
      () => pointsOfInterest.select(point)
    ]) {
      change();
      assert.deepEqual(room.presencePatches.at(-1)?.mirror, view());
    }
    assert.deepEqual(view(), { tool: "paint", size: 8, material, pointOfInterest: point });

    release();
    const shared = room.presencePatches.length;
    sculpt.update({ tool: "holes" });
    assert.equal(room.presencePatches.length, shared);
  });

  test("takes the followed person's view without storing it, then gives back the local one", () => {
    const { document, release, stored, view, follow } = mirrorSetup();
    const theirs = {
      tool: "holes",
      size: 20,
      material: document.addMaterial(),
      pointOfInterest: document.addPointOfInterest()
    };
    const own = view();
    const ownStored = stored();

    follow(theirs);
    assert.deepEqual(view(), theirs);
    assert.equal(stored(), ownStored);

    PeerFollow.page.personId = null;
    assert.deepEqual(view(), own);
    release();
  });

  test("takes the followed person's material once the terrain holds it", () => {
    const { document, selection, release, follow } = mirrorSetup();
    const commands: TerrainCommand[] = [];
    document.subscribe("change", ({ command }) => commands.push(command));
    const material = document.addMaterial();
    assert.ok(material !== null);
    document.removeMaterial(material);
    follow({ tool: "paint", size: 8, material });
    assert.notEqual(selection.selected, material);

    document.applyRemote(commands[0]);
    assert.equal(selection.selected, material);
    release();
  });

  test("ignores a view without a known tool or a size", () => {
    for (const mirror of ["paint", { tool: "laser", size: 20 }, { tool: "paint", size: "20" }]) {
      const { release, view, follow } = mirrorSetup();
      const own = view();

      follow(mirror);
      assert.deepEqual(view(), own, JSON.stringify(mirror));
      PeerFollow.page.personId = null;
      release();
    }
  });
});
