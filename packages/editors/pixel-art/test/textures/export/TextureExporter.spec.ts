// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { render } from "lit";
import { decodePng } from "@jolly-pixel/image";
import type { PixelArtCanvas } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import {
  TextureExporter,
  type TextureExportFormat
} from "../../../src/textures/export/TextureExporter.ts";
import { FakeCanvas } from "../../fixtures/canvas.ts";
import { createHost } from "../../fixtures/host.ts";

// CONSTANTS
const kAlbedo = [255, 0, 0, 255, 0, 0, 255, 128];

function open(
  hasNormalMap: boolean,
  offersNormalMap = true
) {
  const canvas = Object.assign(new FakeCanvas(), {
    textureCanvas: () => {
      return {
        width: 2,
        height: 1,
        getContext: () => {
          return {
            getImageData: () => {
              return { data: new Uint8ClampedArray(kAlbedo) };
            }
          };
        }
      };
    }
  });
  if (hasNormalMap) {
    canvas.document.enableNormalMap();
  }
  const session = {
    active: canvas.asCanvas() as PixelArtCanvas | null
  };
  const exporter = new TextureExporter(createHost(), {
    canvas: () => session.active,
    normalMap: () => offersNormalMap
  });

  return {
    session,
    normals: canvas.document.normals,
    exporter,
    async decode(format: TextureExportFormat) {
      const file = await exporter.capture(format);
      assert.ok(file);
      const { width, height, data } = await decodePng(file.bytes);

      return [file.name, width, height, [...data]];
    },
    parts(): (string | null)[] {
      const container = document.createElement("div");
      render(exporter.render(), container);

      return [...container.querySelectorAll("button")]
        .map((button) => button.getAttribute("part"));
    }
  };
}

describe("TextureExporter", () => {
  test("captures the albedo pixels as texture.png, and nothing without a canvas", async() => {
    const { session, exporter, decode } = open(false);

    assert.deepEqual(await decode("albedo"), ["texture.png", 2, 1, kAlbedo]);
    session.active = null;
    assert.equal(await exporter.capture("albedo"), null);
  });

  test("captures the normal map, its green channel inverted for DirectX only, and releases it", async() => {
    const { normals, decode } = open(true);
    const release = normals.retain();

    assert.deepEqual(
      await decode("normal-directx"),
      ["texture.normal.png", 2, 1, [128, 127, 255, 255, 128, 127, 255, 255]]
    );
    assert.deepEqual(
      await decode("normal-opengl"),
      ["texture.normal.png", 2, 1, [128, 128, 255, 255, 128, 128, 255, 255]]
    );
    release();
    assert.equal(normals.retained, false);
  });

  test("offers normal map formats only when the panel enables them and the document has one", async() => {
    for (const unavailable of [open(true, false), open(false)]) {
      assert.deepEqual(unavailable.parts(), ["export-button"]);
      assert.equal(await unavailable.exporter.capture("normal-opengl"), null);
    }
    assert.deepEqual(open(true).parts(), [
      "export-button",
      "export-albedo-button",
      "export-normal-opengl",
      "export-normal-directx"
    ]);
  });
});
