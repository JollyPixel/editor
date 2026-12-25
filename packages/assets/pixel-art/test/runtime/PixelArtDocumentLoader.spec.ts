// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  AssetRecord,
  type AssetLoadContext
} from "@jolly-pixel/asset";
import {
  encodePixelArtFile,
  NormalMapConfig,
  PixelDocument,
  serializePixelDocument
} from "@jolly-pixel/pixel-draw.renderer";
import * as THREE from "three";

// Import Internal Dependencies
import {
  PIXEL_ART_DOCUMENT,
  RUNTIME_COMPONENTS
} from "#src/runtime/index.ts";
import {
  BLUE,
  documentContent,
  pixelState,
  RED,
  stackedRegion
} from "../fixtures/commands.ts";

test("the runtime loads a .pixelart file as a whole pixel document", async(t) => {
  const state = pixelState({ x: 2, y: 1 });
  state.buffer.drawPixels([{ x: 1, y: 0 }], RED);
  state.uv.restore(stackedRegion("r1"));
  state.apply({
    action: "normal-map-toggled",
    metadata: { config: NormalMapConfig.create({ strength: 3 }).toJSON() }
  });
  state.apply({ action: "palette-replaced", metadata: { colors: [RED, BLUE] } });
  state.apply({
    action: "uv-net-saved",
    metadata: { net: { id: "caps", name: "Caps", rows: [[["top"]]] } }
  });
  const file = new TextDecoder().decode(encodePixelArtFile(serializePixelDocument(state)));
  t.mock.method(THREE.FileLoader.prototype, "loadAsync", async(path: string) => {
    assert.equal(path, "textures/hero.pixelart");

    return file;
  });
  const [definition] = RUNTIME_COMPONENTS.loaders ?? [];
  assert.equal(definition.type, PIXEL_ART_DOCUMENT);

  const document = await definition.create(new THREE.LoadingManager()).load(new AssetRecord({
    id: "hero",
    kind: "pixelart",
    path: "textures/hero.pixelart"
  }), {} as AssetLoadContext);

  assert.ok(document instanceof PixelDocument);
  assert.deepEqual(documentContent(document), documentContent(state));
});
