// Import Node.js Dependencies
import {
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  AssetCatalog,
  AssetCoordinator,
  AssetLoaderAlreadyExistsError,
  AssetRecord,
  AssetReference,
  AssetType
} from "@jolly-pixel/asset";
import { Systems } from "@jolly-pixel/ecs";
import {
  createDefaultContainer,
  write
} from "three/examples/jsm/libs/ktx-parse.module.js";

// Import Internal Dependencies
import {
  FontAssetType,
  ModelAssetLoader,
  ModelAssetType,
  SceneFileAssetType,
  SoundAssetType,
  TEXTURE_ASSET,
  TextureAssetLoader,
  createDefaultAssetLoaders,
  type DefaultAssetLoadersOptions
} from "../../src/assets/index.ts";
import {
  LazyCompressedTextureLoader,
  type DisposableCompressedTextureLoader
} from "../../src/assets/loaders/LazyCompressedTextureLoader.ts";
import { dataFiles } from "../helpers/dataFiles.ts";

function load<T>(
  type: AssetType<T>,
  path: string,
  options: DefaultAssetLoadersOptions = {},
  manager = new THREE.LoadingManager()
): Promise<T> {
  const coordinator = new AssetCoordinator({
    catalog: new AssetCatalog([
      new AssetRecord({ id: "asset", kind: type.kind, path })
    ]),
    loaders: createDefaultAssetLoaders(manager, options)
  });

  return coordinator.load(new AssetReference("asset", type));
}

describe("createDefaultAssetLoaders", () => {
  test("loads fonts, sounds and JSON files by asset type", async(t) => {
    const manager = dataFiles({
      "a.json": "{\"glyphs\":{}}",
      "a.ogg": "bytes"
    });
    const buffer = { duration: 1 };
    t.mock.method(THREE.AudioContext, "getContext", () => {
      return { decodeAudioData: async() => buffer };
    });
    const sound = await load(SoundAssetType, "a.ogg", {}, manager);

    assert.strictEqual(sound.buffer, buffer);
    assert.deepStrictEqual(sound.settings, Systems.SOUND_SETTINGS_DEFAULTS);
    assert.deepStrictEqual((await load(FontAssetType, "a.json", {}, manager)).data, { glyphs: {} });
    for (const type of [SceneFileAssetType, Systems.ENVIRONMENT_ASSET]) {
      assert.deepStrictEqual(await load<unknown>(type, "a.json", {}, manager), { glyphs: {} });
    }
  });

  test("registers custom loaders built with the same loading manager", async() => {
    const manager = new THREE.LoadingManager();
    const custom = new AssetType<THREE.LoadingManager>("custom");

    assert.strictEqual(
      await load(custom, "custom/value.txt", {
        loaders: [{ type: custom, create: (received) => {
          return { load: async() => received };
        } }]
      }, manager),
      manager
    );
  });

  test("rejects a custom loader for a kind the built-in loaders handle", () => {
    assert.throws(
      () => createDefaultAssetLoaders(new THREE.LoadingManager(), {
        loaders: [{ type: ModelAssetType, create: (manager) => new ModelAssetLoader(manager) }]
      }),
      AssetLoaderAlreadyExistsError
    );
  });
});

describe("TextureAssetLoader", () => {
  test("loads .ktx2 sources through the given loader, trilinear with mip levels", async() => {
    const mipmap = { data: new Uint8Array(256), width: 16, height: 16 };
    for (const [path, mipmaps, minFilter] of [
      ["grass.KTX2", [], THREE.NearestFilter],
      ["grass.ktx2", [mipmap, mipmap], THREE.LinearMipmapLinearFilter]
    ] as const) {
      const requested: string[] = [];
      const texture = await load(TEXTURE_ASSET, path, {
        ktx2: {
          loadAsync: async(url) => {
            requested.push(url);

            return new THREE.CompressedTexture([...mipmaps], 16, 16);
          }
        }
      });

      assert.deepStrictEqual(requested, [path]);
      assert.partialDeepStrictEqual(texture, {
        magFilter: THREE.NearestFilter,
        minFilter,
        colorSpace: THREE.SRGBColorSpace
      });
    }
  });

  test("rejects a .ktx2 source when no KTX2 loader is configured", async() => {
    await assert.rejects(
      new TextureAssetLoader(new THREE.LoadingManager())
        .load(new AssetRecord({ id: "grass", kind: "texture", path: "grass.ktx2" })),
      {
        message: "Failed to load texture: grass.ktx2",
        cause: new Error("No KTX2 loader configured")
      }
    );
  });
});

describe("LazyCompressedTextureLoader", () => {
  test("creates one loader for concurrent loads, disposed even while being created", async() => {
    const { promise, resolve } =
      Promise.withResolvers<DisposableCompressedTextureLoader>();
    const calls: string[] = [];
    const loader = new LazyCompressedTextureLoader(() => {
      calls.push("create");

      return promise;
    });
    assert.equal(calls.length, 0);
    const loading = Promise.all([loader.loadAsync("a.ktx2"), loader.loadAsync("b.ktx2")]);
    loader.dispose();
    resolve({
      loadAsync: async(url) => {
        calls.push(url);

        return new THREE.CompressedTexture([], 4, 4);
      },
      dispose: () => calls.push("dispose")
    });
    await loading;

    assert.deepEqual(calls.toSorted(), ["a.ktx2", "b.ktx2", "create", "dispose"]);
  });

  test("transcodes .ktx2 files for the renderer with the transcoder at the given path", async() => {
    const container = Object.assign(createDefaultContainer(), {
      pixelWidth: 4,
      pixelHeight: 4,
      levels: [{ levelData: new Uint8Array(16), uncompressedByteLength: 16 }]
    });
    const files = dataFiles({ "a.ktx2": String.fromCharCode(...write(container)) });
    const requested: string[] = [];
    const manager = new THREE.LoadingManager().setURLModifier((url) => {
      requested.push(url);

      return files.resolveURL(url);
    });
    const hasFeature = mock.fn((_feature: string) => false);
    const loader = LazyCompressedTextureLoader.ktx2(
      manager,
      "/basis/",
      { isWebGPURenderer: true, hasFeature } as unknown as THREE.WebGPURenderer
    );

    await assert.rejects(loader.loadAsync("a.ktx2"));
    assert.deepEqual(
      requested,
      ["a.ktx2", "/basis/basis_transcoder.js", "/basis/basis_transcoder.wasm"]
    );
    assert.ok(hasFeature.mock.calls.some(
      (call) => call.arguments[0] === "texture-compression-bc"
    ));
  });
});
