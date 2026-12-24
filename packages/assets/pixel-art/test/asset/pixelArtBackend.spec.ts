// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

// Import Third-party Dependencies
import { AssetRoom } from "@jolly-pixel/asset";
import {
  createAssetBackend,
  foldAssetEvent
} from "@jolly-pixel/asset-server";
import { FilesystemAssetSource } from "@jolly-pixel/asset-source/node";
import * as EventStore from "@jolly-pixel/event-store";
import { Server } from "@jolly-pixel/network";
import {
  decodePixelArtFile,
  type PixelArtFile
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import {
  PIXEL_ART_COMMAND,
  PIXEL_ART_KIND,
  pixelArtAssetKind,
  PixelArtState
} from "#src/index.ts";
import {
  command,
  RED
} from "../fixtures/commands.ts";

// CONSTANTS
const kFilePath = "textures/hero.pixelart";
const kSize = { x: 8, y: 8 };

test("only a winning command is stored, then reaches the file, which a cold replay matches", async(t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "jolly-pixel-art-asset-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const handler = pixelArtAssetKind({ defaultSize: kSize });
  const file = path.join(root, kFilePath);
  async function readFile(): Promise<PixelArtFile> {
    return decodePixelArtFile(await fs.readFile(file));
  }
  await fs.mkdir(path.dirname(file));
  await fs.writeFile(file, await handler.serialize(new PixelArtState(kSize)));

  await using eventStore = EventStore.persistence.memory();
  t.mock.timers.enable({ apis: ["setTimeout"] });
  await using backend = await createAssetBackend({
    source: new FilesystemAssetSource(root),
    eventStore,
    handlers: [handler],
    snapshot: { delay: 1_000, maxDelay: 5_000 },
    reconcile: { watch: false }
  });
  const [record] = backend.catalog.snapshot().assets;
  assert.deepEqual([record.path, record.kind], [kFilePath, PIXEL_ART_KIND]);
  const server = new Server();
  backend.attach(server);
  const room = new AssetRoom(PIXEL_ART_KIND, record.id).toString();
  for (const [id, basis, positions] of [
    ["A", undefined, [{ x: 1, y: 1 }, { x: 2, y: 2 }]],
    ["B", 0, [{ x: 1, y: 1 }]]
  ] as const) {
    const connection = server.connect(
      { id, sendFrame: () => void 0, close: () => void 0 },
      { subject: id, role: "default" }
    );
    await connection.receive({ room, kind: "join" });
    await connection.receive({
      room,
      kind: "message",
      payload: command("stroke", { color: RED, positions: [...positions] }, { basis })
    });
  }
  const events = await eventStore.reader.list(record.id);
  assert.equal(events.filter(({ eventType }) => eventType === PIXEL_ART_COMMAND).length, 1);
  assert.deepEqual(await readFile(), new PixelArtState(kSize).toJSON());

  t.mock.timers.tick(1_000);
  await backend.flush(record.id);
  const replayed = handler.create(record.id);
  for (const event of events) {
    foldAssetEvent(handler, replayed, event);
  }
  assert.deepEqual(replayed.document.buffer.samplePixel(2, 2), [255, 0, 0, 255]);
  assert.deepEqual(await readFile(), replayed.toJSON());
  await server.close();
});
