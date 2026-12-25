// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  LiveAssetRoom,
  mockAssetRoom
} from "@jolly-pixel/asset-server/testing";

// Import Internal Dependencies
import { modelAssetKind } from "#src/index.ts";
import { modelFileDocumentKind } from "#src/network/client.ts";

test("a model room hands its stored file to a joining client, or null when it is empty", async() => {
  const glb = new Uint8Array([0x67, 0x6C, 0x54, 0x46, 2, 0, 0, 0]);
  for (const [content, expected] of [[glb, glb], [new Uint8Array(), null]] as const) {
    const handler = modelAssetKind();
    const server = new LiveAssetRoom(handler);
    handler.load(server.state, content);

    const room = mockAssetRoom<never, Uint8Array>("A");
    const { document } = modelFileDocumentKind().syncDocument(room);
    assert.equal(document.bytes, null);
    await server.connect("A");
    const messages = server.take<Uint8Array>("A");
    assert.ok(messages.length > 0);
    messages.forEach((message) => room.receive(message));

    assert.deepEqual(document.bytes, expected);
  }
});
