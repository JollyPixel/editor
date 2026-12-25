// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Third-party Dependencies
import { PixelDocument } from "@jolly-pixel/pixel-draw.renderer";
import { Preferences } from "@jolly-pixel/preferences";
import { PeerMarks } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { SceneWaker } from "#src/scene/SceneWaker.ts";
import {
  PresenceStore,
  ViewSettingsStore
} from "#src/state/index.ts";
import { TransformLock } from "#src/features/transform/collaboration/TransformLock.ts";
import { createModelFixture } from "../fixtures/model.ts";
import { createRoom } from "../fixtures/room.ts";

describe("SceneWaker", () => {
  test("requests a frame on each change the scene shows, until disposed", () => {
    const { document, previews } = createModelFixture();
    const size = { x: 16, y: 16 };
    const pixels = new PixelDocument({ size });
    const presence = new PresenceStore();
    const room = createRoom();
    const view = new ViewSettingsStore(new Preferences());
    let frames = 0;
    const waker = new SceneWaker({
      document,
      previews,
      pixels,
      presence,
      lock: new TransformLock({ room }),
      view,
      requestFrame: () => frames++
    });
    room.seedPeer("bob");
    const changes: Record<string, () => void> = {
      edit: () => document.addBlock({ name: "Block" }),
      reset: () => document.load({ nodes: [], materials: [], animationSets: [], referenceImage: null }),
      "material preview": () => previews.set("glass", null, { opacity: 0.5 }),
      paint: () => pixels.paintPixels([{ x: 1, y: 1 }], { r: 255, g: 0, b: 0, a: 255 }),
      resize: () => pixels.resize({ x: 32, y: 32 }),
      peers: () => {
        presence.peers = [];
      },
      "peer selections": () => {
        presence.blockSelections = new PeerMarks();
      },
      "peer hovers": () => {
        presence.blockHovers = new PeerMarks();
      },
      "transform lock": () => room.patchPeerPresence("bob", { transformLock: `uuid-${frames}` }),
      "view settings": () => view.update({ grid: !view.settings.grid })
    };

    for (const [name, change] of Object.entries(changes)) {
      frames = 0;
      change();
      assert.equal(frames, 1, name);
    }

    waker.dispose();
    for (const change of Object.values(changes)) {
      change();
    }
    assert.equal(frames, 1);
  });
});
