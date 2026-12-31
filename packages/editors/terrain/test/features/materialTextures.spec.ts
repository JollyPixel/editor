// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate as settle } from "node:timers/promises";

// Import Third-party Dependencies
import { TextureDocument } from "@jolly-pixel/asset.scene/contract";
import { TerrainDocument } from "@jolly-pixel/asset.terrain/client";
import {
  GROUND_MATERIAL,
  type MaterialImage,
  type MaterialMap,
  type MaterialSurface
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import { MaterialThumbnails } from "#src/features/materials/model/MaterialThumbnails.ts";
import { TextureLeases } from "#src/features/materials/model/TextureLeases.ts";
import { MaterialTextures } from "#src/features/materials/rendering/MaterialTextures.ts";
import { texture } from "../helpers/editing.ts";

function encoded(
  text: string
) {
  return new TextEncoder().encode(text);
}

function leasesSetup() {
  const textures = new Map<string, TextureDocument>();
  const opened: string[] = [];
  const released: string[] = [];
  const leases = new TextureLeases((assetId) => {
    opened.push(assetId);
    const document = new TextureDocument();
    document.load(encoded(assetId));
    textures.set(assetId, document);

    return {
      document,
      ready: Promise.resolve(),
      release: () => released.push(assetId)
    };
  });

  return {
    leases,
    opened,
    released,
    replace: (assetId: string, content: string) => textures.get(assetId)?.load(encoded(content))
  };
}

function materialsSetup() {
  const document = new TerrainDocument();
  document.load({ chunks: [{ x: 0, z: 0 }] });
  const { leases, ...textures } = leasesSetup();
  const surfaces: MaterialSurface[] = [];
  const maps: string[] = [];
  const failed: string[] = [];
  const decoding: boolean[] = [];
  const urls = new Set<string>();
  const materials = new MaterialTextures({
    document,
    view: {
      materialTextureSize: 1024,
      cliff: null,
      materialChanged: (_slot: number, surface: MaterialSurface) => surfaces.push(surface),
      materialRemoved: () => undefined,
      writeMaterialMap: (slot: number, map: MaterialMap, image: MaterialImage | null) => {
        const drawn = image === null ? "none" : `${Reflect.get(image, "label")}@${image.width}`;
        maps.push(`${map} ${slot} ${drawn}`);
      }
    },
    leases,
    decode: (bytes, size) => {
      const label = new TextDecoder().decode(bytes);
      decoding.push(materials.decoding);

      return label === "broken" ?
        Promise.reject(new Error("unsupported format")) :
        Promise.resolve({ label, width: size, height: size, close: () => undefined });
    },
    failed: (assetId) => failed.push(assetId)
  });
  const thumbnails = new MaterialThumbnails({
    document,
    leases,
    createUrl: (bytes) => {
      const url = `blob:${new TextDecoder().decode(bytes)}`;
      urls.add(url);

      return url;
    },
    revokeUrl: (url) => urls.delete(url)
  });

  return {
    ...textures,
    document,
    surfaces,
    failed,
    decoding,
    urls,
    materials,
    thumbnails,
    drawn: async() => {
      await settle();

      return maps.splice(0).sort();
    }
  };
}

describe("TextureLeases", () => {
  test("holders share one lease, all hear its resets, and it ends once with the last release", () => {
    const { leases, opened, released, replace } = leasesSetup();
    const heard: string[] = [];
    const gpu = leases.hold("rock", () => heard.push("gpu"));
    const thumbnail = leases.hold("rock", () => heard.push("thumbnail"));

    replace("rock", "rock-v2");
    thumbnail.release();
    replace("rock", "rock-v3");
    assert.deepEqual([opened, released], [["rock"], []]);

    gpu.release();
    gpu.release();
    replace("rock", "rock-v4");
    assert.deepEqual(heard, ["gpu", "thumbnail", "gpu"]);
    assert.deepEqual(released, ["rock"]);
  });
});

describe("material textures", () => {
  test("a change of material, texture size or content reaches the view and the thumbnails", async() => {
    const setup = materialsSetup();
    const { document, surfaces, failed, urls, materials, thumbnails, drawn } = setup;
    document.updateMaterial(GROUND_MATERIAL.id, {
      albedo: texture("grass"),
      normal: texture("grass"),
      tiling: 8,
      stochastic: true
    });
    assert.deepEqual(surfaces.at(-1), { tiling: 8, stochastic: true, heightBlend: false });
    assert.deepEqual(await drawn(), ["albedo 0 grass@1024", "normal 0 grass@1024"]);
    assert.deepEqual([...setup.decoding, materials.decoding], [true, true, false]);
    assert.equal(thumbnails.url("grass"), "blob:grass");

    document.changeTextureSize(512);
    assert.deepEqual(
      await drawn(),
      ["albedo 0 grass@512", "height 0 none", "normal 0 grass@512", "orm 0 none"]
    );

    let changes = 0;
    thumbnails.on("change", () => changes++);
    setup.replace("grass", "broken");
    assert.deepEqual(await drawn(), ["albedo 0 none", "normal 0 none"]);
    assert.deepEqual(failed, ["grass", "grass"]);
    assert.equal(thumbnails.url("grass"), "blob:broken");
    assert.deepEqual([[...urls], changes], [["blob:broken"], 1]);
  });

  test("a texture is leased once, until unused, a terrain reload or the disposal of its users", async() => {
    const { document, materials, thumbnails, urls, opened, released } = materialsSetup();
    document.updateMaterial(GROUND_MATERIAL.id, { albedo: texture("rock"), height: texture("rock") });
    const sand = document.addMaterial({ albedo: texture("rock") });
    assert.ok(sand !== null);
    await settle();
    document.updateMaterial(GROUND_MATERIAL.id, { albedo: null, height: null });
    assert.deepEqual([opened, released], [["rock"], []]);
    document.removeMaterial(sand);
    assert.deepEqual([released, urls.size, thumbnails.url("rock")], [["rock"], 0, null]);

    document.updateMaterial(GROUND_MATERIAL.id, { albedo: texture("grass") });
    await settle();
    document.load({ chunks: [{ x: 0, z: 0 }] });
    assert.deepEqual([released, urls.size], [["rock", "grass"], 0]);

    document.updateMaterial(GROUND_MATERIAL.id, { albedo: texture("sand") });
    await settle();
    materials.dispose();
    thumbnails.dispose();
    document.updateMaterial(GROUND_MATERIAL.id, { albedo: texture("snow") });
    assert.deepEqual([released, urls.size], [["rock", "grass", "sand"], 0]);
    assert.deepEqual(opened, ["rock", "grass", "sand"]);
  });
});
