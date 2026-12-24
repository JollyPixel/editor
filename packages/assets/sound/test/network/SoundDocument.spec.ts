// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  LiveAssetRoom,
  mockAssetRoom
} from "@jolly-pixel/asset-server/testing";
import { Systems } from "@jolly-pixel/ecs";
import type { CommandChange } from "@jolly-pixel/history";

// Import Internal Dependencies
import { soundAssetKind } from "#src/index.ts";
import {
  SoundDocument,
  soundDocumentKind,
  type SoundCommand,
  type SoundImage,
  type SoundNetworkCommand
} from "#src/network/client.ts";
import { SINE_OGG } from "../helpers/sound.ts";

async function openRoom(
  content: Uint8Array
) {
  const handler = soundAssetKind();
  const server = new LiveAssetRoom(handler);
  handler.load(server.state, content);
  await server.connect("A");

  return {
    server,
    peer: (set: object) => server.receive("A", {
      action: "sound-settings-changed",
      set,
      clientId: "A",
      seq: 1,
      timestamp: 1,
      basis: 0
    }),
    async join() {
      const room = mockAssetRoom<SoundNetworkCommand, Uint8Array>("B");
      const { document } = soundDocumentKind().syncDocument(room);
      await server.connect("B");
      for (const message of server.take<Uint8Array>("B")) {
        room.receive(message);
      }

      return { room, document };
    }
  };
}

describe("SoundDocument", () => {
  test("gets the stored bytes, read-only without a readable Ogg header", async() => {
    const unreadable = new TextEncoder().encode("OggS but not a page");
    for (const [content, bytes] of [[unreadable, unreadable], [new Uint8Array(), null]] as const) {
      const { server, peer, join } = await openRoom(content);
      const { document } = await join();
      assert.deepEqual(document.bytes, bytes);
      assert.equal(document.change({ volume: 0.5 }), false);

      await peer({ volume: 0.5 });
      assert.deepEqual(server.state.settings, Systems.SOUND_SETTINGS_DEFAULTS);
    }
  });

  test("catches up with earlier changes, then writes the same bytes as the room", async() => {
    const { server, peer, join } = await openRoom(SINE_OGG);
    await peer({ category: "music", loop: true });

    const { room, document } = await join();
    assert.equal(document.settings.category, "music");
    assert.equal(document.settings.loop, true);
    assert.deepEqual(document.bytes, server.state.bytes);

    assert.ok(document.change({ volume: 0.4 }));
    assert.equal(room.sent.length, 1);
    await server.receive("B", room.sent[0]);
    assert.equal(server.state.settings.volume, 0.4);
    assert.deepEqual(document.bytes, server.state.bytes);

    await peer({ volume: 0.9 });
    assert.equal(server.state.settings.volume, 0.4, "a late change of the same setting is refused");
    await peer({ pitch: 2 });
    assert.equal(server.state.settings.pitch, 2, "a late change of another setting is kept");
  });

  test("is protected by a room that refuses settings out of bounds", async() => {
    const { server, peer } = await openRoom(SINE_OGG);
    const spatial = { ...Systems.SOUND_SPATIAL_DEFAULTS };
    for (const set of [
      {},
      { unknown: 1 },
      { category: "" },
      { category: "c".repeat(65) },
      { volume: -0.1 },
      { volume: 2 },
      { loop: 1 },
      { loopStart: -1 },
      { pitch: 0 },
      { pitch: 17 },
      { pitchVariation: -0.1 },
      { pitchVariation: 1 },
      { maxInstances: 1.5 },
      { maxInstances: -1 },
      { spatial: { refDistance: 1 } },
      { spatial: { ...spatial, distanceModel: "cubic" } }
    ]) {
      await assert.rejects(peer(set), TypeError, JSON.stringify(set));
    }
    assert.deepEqual(server.state.bytes, SINE_OGG);
  });

  test("undoes one change, and rewinds them all", () => {
    const document = new SoundDocument();
    document.load(SINE_OGG);
    const changes: CommandChange<SoundCommand, SoundImage>[] = [];
    document.on("change", (change) => changes.push(change));

    document.change({ category: "music" });
    document.change({ volume: 0.25 });
    document.change({ volume: 0.5 });
    document.applyStep(changes[2].inverse[0]);
    assert.equal(document.settings.volume, 0.25);
    assert.equal(document.settings.category, "music");

    document.revert(changes.map(({ image }) => image));

    assert.deepEqual(document.settings, Systems.SOUND_SETTINGS_DEFAULTS);
    const header = Systems.OggHeader.parse(document.bytes ?? new Uint8Array());
    assert.deepEqual(Systems.readSoundSettings(header), Systems.SOUND_SETTINGS_DEFAULTS);
  });
});
