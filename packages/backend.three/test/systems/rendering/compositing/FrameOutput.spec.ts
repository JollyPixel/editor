// Import Node.js Dependencies
import {
  describe,
  test,
  mock
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { FrameOutput } from "../../../../src/rendering/compositing/FrameOutput.ts";
import { FrameTarget } from "../../../../src/rendering/compositing/FrameTarget.ts";
import { RegionClear } from "../../../../src/rendering/compositing/RegionClear.ts";
import { createRendererSpy } from "../helpers.ts";

describe("Systems.Rendering.FrameOutput", () => {
  function setup() {
    const compiles: PromiseWithResolvers<void>[] = [];
    const revealed = mock.fn();
    let drawn: THREE.Object3D | null = null;
    const output = new FrameOutput({
      render: (object) => {
        drawn = object;
      },
      compileAsync: () => {
        compiles.push(Promise.withResolvers<void>());

        return compiles[compiles.length - 1].promise;
      }
    }, new THREE.Texture(), revealed);

    return {
      compiles,
      revealed,
      draw(toneMapping: THREE.ToneMapping): THREE.Object3D | null {
        output.draw(toneMapping, THREE.SRGBColorSpace);

        return drawn;
      }
    };
  }

  test("keeps drawing the previous output until the new one compiled", async() => {
    const { compiles, revealed, draw } = setup();
    const neutral = draw(THREE.NeutralToneMapping);
    assert.ok(neutral);
    assert.strictEqual(compiles.length, 0);

    draw(THREE.ACESFilmicToneMapping);
    assert.strictEqual(draw(THREE.ACESFilmicToneMapping), neutral);
    assert.strictEqual(compiles.length, 1);
    compiles[0].resolve();
    await setImmediate();
    assert.notStrictEqual(draw(THREE.ACESFilmicToneMapping), neutral);
    assert.strictEqual(revealed.mock.callCount(), 1);
  });

  test("drops a pending output when the shown one is wanted again", async() => {
    const { compiles, revealed, draw } = setup();
    const neutral = draw(THREE.NeutralToneMapping);
    draw(THREE.AgXToneMapping);
    draw(THREE.NeutralToneMapping);
    compiles[0].resolve();
    await setImmediate();

    assert.strictEqual(draw(THREE.NeutralToneMapping), neutral);
    assert.strictEqual(revealed.mock.callCount(), 0);
  });
});

describe("Systems.Rendering.FrameTarget", () => {
  test("draws into a target that follows the viewport, then on the canvas untouched", () => {
    const renderer = createRendererSpy();
    const { setViewport } = renderer;
    const target = new FrameTarget(renderer as any);
    target.begin(4);
    const drawn = renderer.getRenderTarget();
    assert.ok(drawn);
    assert.deepStrictEqual([drawn.samples, drawn.width, drawn.height], [4, 1600, 1200]);
    renderer.getViewport = (vector) => vector.set(10, 0, 400, 600);
    renderer.setViewport(10, 0, 400, 600);
    assert.deepStrictEqual(drawn.viewport.toArray(), [20, 0, 800, 1200]);
    assert.deepStrictEqual(setViewport.mock.calls[0].arguments, [10, 0, 400, 600]);

    let toneMappingAtDraw: THREE.ToneMapping | null = null;
    renderer.render.mock.mockImplementation(() => {
      toneMappingAtDraw = renderer.toneMapping;
      assert.strictEqual(renderer.getRenderTarget(), null);
    });
    target.present();
    assert.strictEqual(toneMappingAtDraw, THREE.NoToneMapping);
    assert.strictEqual(renderer.setViewport, setViewport);
    assert.strictEqual(renderer.toneMapping, THREE.NeutralToneMapping);
    assert.strictEqual(renderer.outputColorSpace, THREE.SRGBColorSpace);
  });
});

describe("Systems.Rendering.RegionClear", () => {
  test("fills the region with the color, or the premultiplied clear color", () => {
    const renderer = Object.assign(createRendererSpy(), {
      getClearColor: (color: THREE.Color) => color.setRGB(1, 0.5, 0),
      getClearAlpha: () => 0.5
    });
    const regionClear = new RegionClear(renderer as any);
    for (const [color, filled] of [
      [new THREE.Color(0, 1, 0), [0, 1, 0, 1]],
      [null, [0.5, 0.25, 0, 0.5]]
    ] as const) {
      regionClear.draw(color);
      const quad: THREE.QuadMesh = renderer.render.mock.calls.at(-1)?.arguments[0];
      const { fragmentNode } = quad.material as THREE.NodeMaterial;
      const { value } = fragmentNode as THREE.UniformNode<"vec4", THREE.Vector4>;

      assert.deepStrictEqual(value.toArray(), filled);
    }
  });
});
