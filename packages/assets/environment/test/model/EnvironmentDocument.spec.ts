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
import { CommandHistory } from "@jolly-pixel/history";

// Import Internal Dependencies
import { environmentAssetKind } from "#src/index.ts";
import {
  EnvironmentDocument,
  environmentDocumentKind,
  type EnvironmentFile,
  type EnvironmentNetworkCommand
} from "#src/network/client.ts";

// CONSTANTS
const kNight = { kind: "night" } as const;
const kFog = { kind: "exp2", color: "#102030", density: 0.05 } as const;

async function openRoom() {
  const server = new LiveAssetRoom(environmentAssetKind());
  await server.connect("A");
  await server.connect("B");
  let seq = 0;

  return {
    server,
    send: (clientId: string, set: object) => server.receive(clientId, {
      action: "environment-changed",
      set,
      clientId,
      seq: ++seq,
      timestamp: seq,
      basis: 0
    })
  };
}

describe("EnvironmentDocument", () => {
  test("undoes a change of a section, unless a peer changed that section since", () => {
    const document = new EnvironmentDocument();
    const history = new CommandHistory<"environment">();
    history.register(document.history({ scope: "environment" }));

    document.change({ fog: kFog });
    assert.equal(history.state("environment").undoLabel, "Edit environment");
    document.applyRemote({ action: "environment-changed", set: { sky: kNight } });
    assert.equal(history.undo("environment"), true);
    assert.deepEqual(document.file, { ...Systems.ENVIRONMENT_PRESETS.default, sky: kNight });

    document.change({ fog: kFog });
    document.applyRemote({ action: "environment-changed", set: { fog: { ...kFog, density: 1 } } });
    assert.equal(history.undo("environment"), false);
    assert.equal(history.state("environment").refused[0].refused.reason, "peer");
  });

  test("reverts several changes of a section to its first value, and keeps the others", () => {
    const document = new EnvironmentDocument();
    const images: Parameters<typeof document.revert>[0][number][] = [];
    document.on("change", ({ image }) => images.push(image));

    document.change({ fog: kFog });
    document.change({ fog: { ...kFog, density: 1 } });
    document.change({ sky: kNight });
    document.revert(images.slice(0, 2));

    assert.deepEqual(document.file, { ...Systems.ENVIRONMENT_PRESETS.default, sky: kNight });
  });

  test("joins a room that merges edits of different sections, and keeps its own newer one", async() => {
    const { server, send } = await openRoom();
    await send("A", { sky: kNight });
    await send("B", { fog: kFog });
    await send("B", { sky: { kind: "day" } });

    const room = mockAssetRoom<EnvironmentNetworkCommand, EnvironmentFile>("C");
    const { document } = environmentDocumentKind().syncDocument(room);
    await server.connect("C");
    server.take<EnvironmentFile>("C").forEach((message) => room.receive(message));
    assert.deepEqual(document.file, { ...Systems.ENVIRONMENT_PRESETS.default, sky: kNight, fog: kFog });

    const toneMapping = { kind: "aces", exposure: 1 } as const;
    document.change({ toneMapping });
    await send("A", { toneMapping: { kind: "agx", exposure: 1.1 } });
    await send("A", { voxel: { blockLightFalloff: "focused", shadowFill: 1 } });
    server.take<EnvironmentFile>("C").forEach((message) => room.receive(message));
    assert.deepEqual(document.file.toneMapping, toneMapping);
    assert.equal(document.file.voxel.shadowFill, 1);
  });

  test("is protected by a room that refuses sections out of bounds", async() => {
    const { server, send } = await openRoom();
    const sun = { color: "#ffffff", intensity: 1, azimuth: 0, elevation: 0 };
    for (const set of [
      {},
      { version: 1 },
      { sky: { kind: "color", color: "red" } },
      { sun: { ...sun, elevation: 120 } },
      { sun: { ...sun, elevation: -91 } },
      { sun: { ...sun, intensity: -1 } },
      { fog: { ...kFog, density: -1 } },
      { fog: { kind: "linear", color: "#ffffff", near: -1, far: 1 } },
      { fog: { kind: "linear", color: "#ffffff", near: 0, far: -1 } },
      { glow: { strength: 1, radius: 2 } },
      { glow: { strength: 1, radius: -1 } }
    ]) {
      await assert.rejects(send("A", set), TypeError, JSON.stringify(set));
    }
    assert.deepEqual(server.state.snapshot(), Systems.ENVIRONMENT_PRESETS.default);
  });
});
