// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import {
  RoomAccess,
  type AccessPanel
} from "../../src/access/RoomAccess.ts";
import type { PixelArtAccess } from "../../src/access/PixelArtAccess.ts";
import type { TextureUpdate } from "../../src/textures/TextureEntry.ts";

class FakePanel implements AccessPanel {
  readonly access = new Map<string, PixelArtAccess>();
  readonly messages: string[] = [];

  updateTexture(
    id: string,
    changes: TextureUpdate
  ): void {
    if (changes.access !== undefined) {
      this.access.set(id, changes.access);
    }
  }

  announce(
    message: string
  ): void {
    this.messages.push(message);
  }

  rights(
    id: string
  ) {
    const access = this.access.get(id);

    return [access?.has("pixels"), access?.readOnly];
  }
}

describe("RoomAccess", () => {
  test("gives each texture the rights of its own room, at every sync", () => {
    const room = new FakeRoom({ clientId: null });
    const viewed = new FakeRoom({ clientId: null });
    const panel = new FakePanel();
    viewed.admit("read");
    new RoomAccess(room, panel, "texture");
    new RoomAccess(viewed, panel, "viewed");
    assert.deepEqual(panel.rights("texture"), [true, false], "before the first sync");
    assert.deepEqual(panel.rights("viewed"), [false, true], "admitted before it attached");

    room.admit("read");
    assert.deepEqual(panel.rights("texture"), [false, true]);

    room.admit("write");
    assert.deepEqual(panel.rights("texture"), [true, false]);
    assert.deepEqual(panel.rights("viewed"), [false, true]);
  });

  test("announces refused pixel commands but not refused presence, until disposed", () => {
    const room = new FakeRoom({ clientId: null });
    const panel = new FakePanel();
    const access = new RoomAccess(room, panel, "texture");

    room.deny("$presence");
    assert.equal(panel.messages.length, 0);
    room.deny("stroke");
    assert.equal(panel.messages.length, 1);

    access.dispose();
    room.admit("read");
    room.deny("stroke");
    assert.deepEqual(panel.rights("texture"), [true, false]);
    assert.equal(panel.messages.length, 1);
  });
});
