// Import Third-party Dependencies
import type { Page } from "@playwright/test";
import { PIXEL_ART_KIND } from "@jolly-pixel/asset.pixel-art";
import {
  createVoxelModelFile,
  VOXEL_MODEL_FILE
} from "@jolly-pixel/asset.voxel-model";
import { CatalogClient } from "@jolly-pixel/asset-server/client";
import {
  createPixelArtFile,
  encodePixelArtFile
} from "@jolly-pixel/pixel-draw.renderer";
import {
  studioSnapshotSchema,
  type StudioSnapshot,
  type StudioSnapshotView
} from "@jolly-pixel/server";
import { StudioRequestClient } from "@jolly-pixel/server/client";

// Import Internal Dependencies
import {
  test,
  expect
} from "./fixtures.ts";
import { agentClient } from "./support/golem.ts";

// CONSTANTS
const kSize = 512;
const kTextureSize = { x: 64, y: 64 };
const kMagenta = [255, 0, 255, 255];
const kMinFramedShare = 0.2;
const kMinEditorShare = 0.002;

function magentaTexture(): Uint8Array {
  const file = createPixelArtFile(
    kTextureSize,
    Uint8Array.from({ length: kTextureSize.x * kTextureSize.y * 4 }, (_, index) => kMagenta[index % 4])
  );

  return encodePixelArtFile(file);
}

async function magentaShare(
  page: Page,
  snapshot: StudioSnapshot
): Promise<number> {
  return page.evaluate(async(data) => {
    const bytes = Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d");
    if (context === null) {
      throw new Error("no 2D context");
    }
    context.drawImage(bitmap, 0, 0);
    const pixels = context.getImageData(0, 0, bitmap.width, bitmap.height).data;
    let magenta = 0;
    for (let offset = 0; offset < pixels.length; offset += 4) {
      const [red, green, blue] = [pixels[offset], pixels[offset + 1], pixels[offset + 2]];
      if (red - green > 60 && blue - green > 60) {
        magenta++;
      }
    }

    return magenta / (pixels.length / 4);
  }, snapshot.data);
}

test("a golem sees an asset framed by the preview page, then through its open editor", async({
  studio,
  account,
  page,
  baseURL
}, testInfo) => {
  test.slow();
  await studio.goto();
  const client = await agentClient(page.request, baseURL ?? "", "Builder");
  const catalog = await CatalogClient.connect(client);
  using requests = StudioRequestClient.join(client);
  const textureId = await catalog.create(`${account}/magenta.pixelart`, magentaTexture());
  const modelId = await catalog.create(`${account}/magenta.voxelmodel.json`, VOXEL_MODEL_FILE.encode(
    createVoxelModelFile({
      texture: {
        id: textureId,
        kind: PIXEL_ART_KIND
      }
    })
  ));

  async function snapshot(
    views?: StudioSnapshotView[]
  ): Promise<StudioSnapshot> {
    const taken: StudioSnapshot[] = [];
    await expect(async() => {
      taken.push(studioSnapshotSchema.parse(await requests.ask({
        action: "snapshot",
        target: { kind: "asset", assetId: modelId },
        views,
        size: kSize
      })));
    }).toPass();
    const [parsed] = taken;
    if (parsed === undefined) {
      throw new Error("the studio answered no snapshot");
    }
    await testInfo.attach(`${parsed.views.join("-")}.png`, {
      body: Buffer.from(parsed.data, "base64"),
      contentType: "image/png"
    });

    return parsed;
  }

  try {
    const framed = await snapshot(["iso", "top"]);
    expect(framed).toMatchObject({ views: ["iso", "top"], width: kSize, height: kSize / 2 });
    expect(await magentaShare(page, framed)).toBeGreaterThan(kMinFramedShare);

    await page.evaluate((assetId) => window.studio?.openAsset(assetId), modelId);
    await studio.frames.expectReady(studio.frames.locate("voxel-model"));
    const editor = await snapshot();
    expect(editor.views).toEqual(["editor"]);
    expect(Math.max(editor.width, editor.height)).toBe(kSize);
    expect(await magentaShare(page, editor)).toBeGreaterThan(kMinEditorShare);
  }
  finally {
    await catalog.removeMany([modelId, textureId]);
    catalog.dispose();
    client.destroy();
  }
});
