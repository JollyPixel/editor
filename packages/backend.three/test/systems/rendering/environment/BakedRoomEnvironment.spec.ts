// Import Node.js Dependencies
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { describe, test } from "node:test";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  BakedRoomEnvironment
} from "../../../../src/rendering/environment/BakedRoomEnvironment.ts";

// CONSTANTS
const kMapPath = new URL(
  "../../../../src/rendering/environment/roomEnvironment.bin",
  import.meta.url
);
const kModulePath = "../../../../src/rendering/environment/BakedRoomEnvironment.ts";
const kSizes = [64, 32, 16, 8];

describe("Systems.BakedRoomEnvironment", () => {
  test("rejects texels of another size than the map", () => {
    assert.throws(
      () => new BakedRoomEnvironment(new Uint16Array(8)),
      RangeError
    );
  });

  test("requests the map once, after the calling job ends", async(t) => {
    const bytes = await fs.readFile(kMapPath);
    const request = t.mock.method(globalThis, "fetch", async() => new Response(bytes));
    const loading = BakedRoomEnvironment.load();
    assert.equal(request.mock.callCount(), 0);

    assert.equal(await loading, await BakedRoomEnvironment.load());
    assert.equal(request.mock.callCount(), 1);
  });

  test("does not take an error page for the map", async(t) => {
    const { BakedRoomEnvironment: Fresh }: typeof import(
      "../../../../src/rendering/environment/BakedRoomEnvironment.ts"
    ) = await import(`${kModulePath}?missing`);
    t.mock.method(globalThis, "fetch", async() => new Response("", { status: 404 }));

    await assert.rejects(Fresh.load(), /failed with status 404/);
  });

  test("copies each mip level into a PMREM cube render target on WebGPU", async() => {
    const texels = new Uint16Array(Uint8Array.from(await fs.readFile(kMapPath)).buffer);
    const calls: unknown[][] = [];
    const copied: number[] = [];
    const renderer = {
      backend: { isWebGPUBackend: true },
      initRenderTarget: (target: THREE.RenderTarget) => calls.push(["init", target]),
      copyTextureToTexture(
        from: THREE.DataArrayTexture,
        to: THREE.Texture,
        ...[, , , level]: unknown[]
      ) {
        const { width, depth, data } = from.image;
        calls.push(["copy", to, level, width, depth]);
        copied.push(...data ?? []);
        from.addEventListener("dispose", () => calls.push(["dispose upload"]));
      }
    };
    const target = new BakedRoomEnvironment(texels)
      .createRenderTarget(renderer as unknown as THREE.Renderer);

    assert.deepEqual(calls, [
      ["init", target],
      ...kSizes.flatMap((size, level) => [
        ["copy", target.texture, level, size, 6],
        ["dispose upload"]
      ])
    ]);
    assert.deepEqual(Uint16Array.from(copied), texels);
    assert.ok(target instanceof THREE.CubeRenderTarget);
    assert.equal(target.texture.isPMREMTexture, true);
    assert.equal(target.texture.type, THREE.HalfFloatType);
    assert.deepEqual(target.texture.mipmaps.map(({ width }) => width), kSizes);
  });
});
