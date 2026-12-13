// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

// Import Third-party Dependencies
import * as EventStore from "@jolly-pixel/event-store";
import { FilesystemAssetSource } from "@jolly-pixel/asset-source/node";
import {
  decodeFrame,
  Server,
  type ClientConnection
} from "@jolly-pixel/network";
import { AssetRoom } from "@jolly-pixel/asset";
import {
  createAssetBackend,
  foldAssetEvent
} from "@jolly-pixel/asset-server";
import {
  decodePixelArtFile,
  deserializePixelDocument,
  encodePixelArtFile,
  PixelBuffer,
  PixelDocumentState,
  serializePixelDocument
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import {
  pixelArtAssetKind,
  PIXEL_ART_COMMAND,
  PIXEL_ART_KIND
} from "#src/index.ts";
import type { PixelNetworkCommand } from "#src/network/protocol/types.ts";

// CONSTANTS
const kSize = {
  x: 8,
  y: 8
};
const kRed = {
  r: 255,
  g: 0,
  b: 0,
  a: 255
};
const kFilePath = "textures/hero.pixelart";

function tempRoot(): Promise<string> {
  return fs.mkdtemp(
    path.join(os.tmpdir(), "jolly-pixel-art-asset-")
  );
}

function client(
  id: string
): ClientConnection & { received: unknown[]; } {
  const received: unknown[] = [];

  return {
    id,
    received,
    sendFrame: (frame) => received.push(decodeFrame(frame).unwrap()),
    close: () => void 0
  };
}

function strokeCommand(
  positions: { x: number; y: number; }[],
  timestamp: number
): PixelNetworkCommand {
  return {
    action: "stroke",
    metadata: {
      color: kRed,
      positions
    },
    clientId: "unused",
    seq: 1,
    timestamp
  };
}

async function commandCount(
  eventStore: EventStore.EventStore,
  assetId: string
): Promise<number> {
  return (await eventStore.reader.list(assetId))
    .filter((event) => event.eventType === PIXEL_ART_COMMAND)
    .length;
}

async function replay(
  eventStore: EventStore.EventStore,
  assetId: string
): Promise<PixelBuffer> {
  const handler = pixelArtAssetKind({ defaultSize: kSize });
  const state = handler.create(assetId);
  for (const event of await eventStore.reader.list(assetId)) {
    foldAssetEvent(handler, state, event);
  }

  return state.document.buffer;
}

function bufferFromFile(
  data: Uint8Array
): PixelBuffer {
  const state = new PixelDocumentState({
    buffer: new PixelBuffer({ size: kSize })
  });
  deserializePixelDocument(decodePixelArtFile(data), state);

  return state.buffer;
}

describe("pixel-art asset kind over a real back-end", () => {
  test("edits reach the file and a cold replay agrees with live state", async(t) => {
    const root = await tempRoot();

    try {
      await using eventStore = EventStore.persistence.memory();
      await fs.mkdir(path.join(root, "textures"), { recursive: true });
      await fs.writeFile(
        path.join(root, kFilePath),
        encodePixelArtFile(
          serializePixelDocument(
            new PixelDocumentState({ buffer: new PixelBuffer({ size: kSize }) })
          )
        )
      );

      t.mock.timers.enable({ apis: ["setTimeout"] });
      await using backend = await createAssetBackend({
        source: new FilesystemAssetSource(root),
        eventStore,
        handlers: [pixelArtAssetKind({ defaultSize: kSize })],
        snapshot: {
          delay: 1_000,
          maxDelay: 5_000
        },
        reconcile: {
          watch: false
        }
      });

      const record = backend.catalog.snapshot().assets
        .find((entry) => entry.path === kFilePath);
      assert.ok(record);
      assert.strictEqual(record.kind, PIXEL_ART_KIND);

      const server = new Server();
      backend.attach(server);
      const room = new AssetRoom(PIXEL_ART_KIND, record.id).toString();

      const peer = client("A");
      const connectionA = server.connect(peer, { subject: peer.id, role: "default" });
      await connectionA.receive({
        room,
        kind: "join"
      });
      await connectionA.receive({
        room,
        kind: "message",
        payload: strokeCommand([
          { x: 1, y: 1 },
          { x: 2, y: 2 }
        ], 1_000)
      });

      assert.strictEqual(await commandCount(eventStore, record.id), 1);

      assert.deepEqual(
        bufferFromFile(
          await fs.readFile(path.join(root, kFilePath))
        ).samplePixel(1, 1),
        [255, 255, 255, 255]
      );

      t.mock.timers.tick(1_000);
      await backend.flush(record.id);

      const onDisk = bufferFromFile(
        await fs.readFile(path.join(root, kFilePath))
      );
      assert.deepEqual(onDisk.samplePixel(1, 1), [255, 0, 0, 255]);
      assert.deepEqual(onDisk.samplePixel(2, 2), [255, 0, 0, 255]);

      assert.deepEqual(
        (await replay(eventStore, record.id)).pixels(),
        onDisk.pixels()
      );

      await server.close();
    }
    finally {
      await fs.rm(root, {
        recursive: true,
        force: true
      });
    }
  });

  test("a command losing conflict resolution is never appended", async() => {
    const root = await tempRoot();

    try {
      await using eventStore = EventStore.persistence.memory();
      await fs.writeFile(
        path.join(root, "a.pixelart"),
        encodePixelArtFile(
          serializePixelDocument(
            new PixelDocumentState({ buffer: new PixelBuffer({ size: kSize }) })
          )
        )
      );

      await using backend = await createAssetBackend({
        source: new FilesystemAssetSource(root),
        eventStore,
        handlers: [pixelArtAssetKind({ defaultSize: kSize })],
        reconcile: {
          watch: false
        }
      });
      const record = backend.catalog.snapshot().assets[0];

      const server = new Server();
      backend.attach(server);
      const room = new AssetRoom(PIXEL_ART_KIND, record.id).toString();

      const connectionA = server.connect(client("A"), { subject: "A", role: "default" });
      const connectionB = server.connect(client("B"), { subject: "B", role: "default" });
      await connectionA.receive({
        room,
        kind: "join"
      });
      await connectionB.receive({
        room,
        kind: "join"
      });

      await connectionA.receive({
        room,
        kind: "message",
        payload: strokeCommand([{ x: 0, y: 0 }], 2_000)
      });
      const afterFirst = await commandCount(eventStore, record.id);

      await connectionB.receive({
        room,
        kind: "message",
        payload: {
          ...strokeCommand([{ x: 0, y: 0 }], 1_000),
          basis: 0
        }
      });

      assert.strictEqual(await commandCount(eventStore, record.id), afterFirst);

      await server.close();
    }
    finally {
      await fs.rm(root, {
        recursive: true,
        force: true
      });
    }
  });
});
