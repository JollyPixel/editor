// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  FoldedAsset,
  openAssetProject
} from "@jolly-pixel/asset-server/testing";
import { decodePixelArtFile } from "@jolly-pixel/pixel-draw.renderer";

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
  const handler = pixelArtAssetKind({ defaultSize: kSize });
  t.mock.timers.enable({ apis: ["setTimeout"] });
  await using project = await openAssetProject({
    handlers: [handler],
    files: { [kFilePath]: await handler.serialize(new PixelArtState(kSize)) },
    snapshot: { delay: 1_000, maxDelay: 5_000 }
  });
  const { backend, source } = project;
  const [record] = backend.catalog.snapshot().assets;
  assert.deepEqual([record.path, record.kind], [kFilePath, PIXEL_ART_KIND]);
  for (const [id, basis, positions] of [
    ["A", undefined, [{ x: 1, y: 1 }, { x: 2, y: 2 }]],
    ["B", 0, [{ x: 1, y: 1 }]]
  ] as const) {
    const client = await project.join(id, record.id);
    await client.send(command("stroke", { color: RED, positions: [...positions] }, { basis }));
  }
  assert.equal((await project.events(record.id, PIXEL_ART_COMMAND)).length, 1);
  assert.deepEqual(decodePixelArtFile(await source.read(kFilePath)), new PixelArtState(kSize).toJSON());

  t.mock.timers.tick(1_000);
  await backend.flush(record.id);
  const replayed = new FoldedAsset(handler);
  for (const event of await project.events(record.id)) {
    replayed.fold(event);
  }
  assert.deepEqual(replayed.state.document.buffer.samplePixel(2, 2), [255, 0, 0, 255]);
  assert.deepEqual(decodePixelArtFile(await source.read(kFilePath)), replayed.state.toJSON());
});
