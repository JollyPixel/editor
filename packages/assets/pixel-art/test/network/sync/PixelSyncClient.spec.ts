// Import Node.js Dependencies
import {
  beforeEach,
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  EditChange,
  encodePngPixels,
  PixelDocument,
  type PixelChange,
  type PixelCommand
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { PixelSyncClient } from "#src/network/sync/PixelSyncClient.ts";
import { pixelEdits } from "#src/history/PixelEdits.ts";
import {
  BLUE,
  command,
  gray,
  packed,
  RED
} from "../../fixtures/commands.ts";
import { readCalls } from "../../helpers/mock.ts";
import { MockRoom } from "../../helpers/room.ts";

// CONSTANTS
const kSize = { x: 4, y: 4 };
const kOrigin = [{ x: 0, y: 0 }];

describe("PixelSyncClient", () => {
  let room: MockRoom;
  let document: PixelDocument;
  let client: PixelSyncClient;

  beforeEach(() => {
    room = new MockRoom({ clientId: "client-A" });
    document = new PixelDocument({ size: kSize });
    client = new PixelSyncClient({
      room,
      document
    });
  });

  describe("local edits", () => {
    test("are sent packed, stamped with the client id, an incrementing seq and the time", (t) => {
      t.mock.timers.enable({ apis: ["Date"], now: 1000 });
      const heard: PixelCommand[] = [];
      document.on("command", (event) => heard.push(event));
      document.paintPixels(kOrigin, gray(1));
      document.resize({ x: 2, y: 2 });

      assert.deepEqual(room.sent, [
        packed(command("stroke", { color: gray(1), positions: kOrigin })),
        command("resized", { size: { x: 2, y: 2 } }, { seq: 2 })
      ]);
      assert.equal(heard.length, 2, "other listeners still hear the edits");
    });

    test("an undo carries the basis of the change it undoes", () => {
      pixelEdits(document).applyStep({ action: "resized", metadata: { size: { x: 1, y: 1 } } }, 7);

      assert.equal(room.sent[0].basis, 7);
    });

    test("an acknowledged command confirms the change behind it, with its version", () => {
      const { receipts } = pixelEdits(document);
      const confirmed: unknown[] = [];
      receipts.subscribe("confirmed", (change, version) => confirmed.push([change, version]));
      room.deliverSnapshot({ size: kSize });
      let edit: PixelChange = EditChange.local({ action: "resized", metadata: { size: kSize } });
      document.on("command", (_event, change) => {
        edit = change;
      });
      document.resize({ x: 1, y: 1 });
      room.emit("message", { type: "command", data: room.sent[0], version: 5 });

      assert.deepEqual(confirmed, [[pixelEdits(document).adapt(edit), 5]]);
      assert.equal(receipts.attached, true);
      client.destroy();
      assert.equal(receipts.attached, false);
    });

    test("ignore their own echo, but take a correction", () => {
      const applied = mock.method(document, "applyRemoteCommand");
      const { id } = document.uv.create({ width: 2, height: 2 });
      room.deliverCommand(room.sent[0]);
      assert.equal(applied.mock.callCount(), 0);
      assert.deepEqual([...document.uv.regions].map((region) => region.id), [id]);

      const correction = command("select-edit", { positions: kOrigin, colors: [gray(3)] });
      room.deliverCommand(packed(correction), "correction");
      assert.deepEqual(readCalls(applied), [[correction, "client-A"]]);
      assert.deepEqual(document.buffer.samplePixel(0, 0), [3, 3, 3, 255]);
    });

    test("pending on one palette slot do not hide what a peer wins, there or elsewhere", () => {
      room.deliverSnapshot({ size: kSize });
      document.changePaletteColor(2, RED);
      const { timestamp } = room.sent[0];
      for (const [index, seq] of [[7, 1], [2, 2]]) {
        room.deliverCommand(command("palette-color-changed", { index, color: BLUE }, {
          clientId: "B",
          timestamp: timestamp + seq
        }));
        assert.deepEqual(document.palette.colorAt(index), BLUE);
      }
    });
  });

  describe("remote messages", () => {
    test("a peer's command applies unpacked, under the peer's id", () => {
      const applied = mock.method(document, "applyRemoteCommand");
      const stroke = command("stroke", {
        color: gray(1),
        positions: [{ x: 0, y: 0 }, { x: 3, y: 1 }]
      }, { clientId: "client-B" });
      room.deliverCommand(packed(stroke));

      assert.deepEqual(readCalls(applied), [[stroke, "client-B"]]);
      assert.deepEqual(document.buffer.samplePixel(3, 1), [1, 1, 1, 255]);
      assert.deepEqual(room.sent, []);
    });

    test("a remote create adds a region, and updates one it already has", () => {
      const { id } = document.uv.create({ width: 2, height: 2 });
      const [sent] = room.sent;
      assert.ok(sent.action === "uv-region-created");
      room.deliverCommand(sent);
      const events: string[] = [];
      document.uv.on("region-created", ({ region }) => events.push(`created ${region.id}`));
      document.uv.on("region-state-changed", ({ region }) => events.push(`changed ${region.id}`));

      for (const region of [sent.metadata.region, { ...sent.metadata.region, id: "other" }]) {
        room.deliverCommand(command("uv-region-created", { region }, { clientId: "client-B" }));
      }
      assert.deepEqual(events, [`changed ${id}`, "created other"]);
    });

    test("a PNG snapshot loads before the commands that follow it, and readies the client once", async() => {
      const ready = mock.fn();
      client.on("ready", ready);
      const size = { x: 1, y: 1 };
      const pixels = new Uint8ClampedArray([1, 2, 3, 255]);
      room.deliverSnapshot({ size, pixels: await encodePngPixels(pixels, size) });
      room.deliverCommand(command("resized", { size: { x: 2, y: 1 } }, { clientId: "client-B" }));
      assert.deepEqual(document.size(), kSize);
      assert.equal(client.ready, false);

      await client.whenReady();
      assert.deepEqual(document.size(), { x: 2, y: 1 });
      assert.deepEqual(document.buffer.samplePixel(0, 0), [1, 2, 3, 255]);

      room.deliverSnapshot();
      assert.equal(client.ready, true);
      assert.equal(ready.mock.callCount(), 1);
    });

    test("the asset room's rejected notice is emitted", () => {
      const notices: unknown[] = [];
      client.on("notice", (notice) => notices.push(notice));
      const rejected = { type: "rejected", reason: "disk full" } as const;
      room.emit("message", rejected);

      assert.deepEqual(notices, [rejected]);
    });
  });
});
