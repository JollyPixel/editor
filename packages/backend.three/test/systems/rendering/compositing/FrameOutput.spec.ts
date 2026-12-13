// Import Node.js Dependencies
import {
  describe,
  test,
  mock
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { FrameOutput } from "../../../../src/rendering/compositing/FrameOutput.ts";

describe("Systems.Rendering.FrameOutput", () => {
  function setup() {
    const compiles: PromiseWithResolvers<void>[] = [];
    const renderer = {
      render: mock.fn((_object: THREE.Object3D, _camera: THREE.Camera) => void 0),
      compileAsync: mock.fn((_object: THREE.Object3D, _camera: THREE.Camera) => {
        const compile = Promise.withResolvers<void>();
        compiles.push(compile);

        return compile.promise;
      })
    };
    const revealed = mock.fn();
    const output = new FrameOutput(renderer, new THREE.Texture(), revealed);

    function drawn(): THREE.Object3D {
      const call = renderer.render.mock.calls.at(-1);
      assert.ok(call);

      return call.arguments[0];
    }

    return { renderer, compiles, revealed, output, drawn };
  }

  test("draws the first output without waiting for a compile", () => {
    const { renderer, output } = setup();

    output.draw(THREE.NeutralToneMapping, THREE.SRGBColorSpace);

    assert.strictEqual(renderer.render.mock.callCount(), 1);
    assert.strictEqual(renderer.compileAsync.mock.callCount(), 0);
  });

  test("keeps drawing the previous output until the new one compiled", async() => {
    const { renderer, compiles, revealed, output, drawn } = setup();

    output.draw(THREE.NeutralToneMapping, THREE.SRGBColorSpace);
    const neutral = drawn();
    output.draw(THREE.ACESFilmicToneMapping, THREE.SRGBColorSpace);
    output.draw(THREE.ACESFilmicToneMapping, THREE.SRGBColorSpace);

    assert.strictEqual(drawn(), neutral);
    assert.strictEqual(renderer.compileAsync.mock.callCount(), 1);

    compiles[0].resolve();
    await compiles[0].promise;
    await Promise.resolve();
    output.draw(THREE.ACESFilmicToneMapping, THREE.SRGBColorSpace);

    assert.notStrictEqual(drawn(), neutral);
    assert.strictEqual(revealed.mock.callCount(), 1);
  });

  test("drops a pending output when the shown one is wanted again", async() => {
    const { compiles, revealed, output, drawn } = setup();

    output.draw(THREE.NeutralToneMapping, THREE.SRGBColorSpace);
    const neutral = drawn();
    output.draw(THREE.AgXToneMapping, THREE.SRGBColorSpace);
    output.draw(THREE.NeutralToneMapping, THREE.SRGBColorSpace);

    compiles[0].resolve();
    await compiles[0].promise;
    await Promise.resolve();
    output.draw(THREE.NeutralToneMapping, THREE.SRGBColorSpace);

    assert.strictEqual(drawn(), neutral);
    assert.strictEqual(revealed.mock.callCount(), 0);
  });
});
