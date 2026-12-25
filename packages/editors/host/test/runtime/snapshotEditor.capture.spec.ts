// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { Runtime } from "@jolly-pixel/backend.three";
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { snapshotEditor } from "#src/runtime/snapshotEditor.ts";
import { stubProperty } from "../helpers/stub.ts";

class FakeRenderer {
  pendingCompiles = 2;
  readonly views: THREE.Camera[] = [];
  readonly targets: Array<THREE.RenderTarget | null> = [];
  readonly renderComponents: object[];
  readonly source = {
    autoClear: false,
    coordinateSystem: THREE.WebGPUCoordinateSystem,
    getRenderTarget: () => null,
    getClearAlpha: () => 1,
    getClearColor: (color: THREE.Color) => color,
    setClearColor: () => undefined,
    setRenderTarget: (target: THREE.RenderTarget | null) => this.targets.push(target),
    render: (_scene: THREE.Object3D, camera: THREE.Camera) => this.views.push(camera),
    readRenderTargetPixelsAsync: async(
      _target: THREE.RenderTarget,
      ...[, , width, height]: number[]
    ) => new Uint8Array(width * height * 4)
  };

  constructor(
    threeCamera: THREE.Camera
  ) {
    this.renderComponents = [
      {
        depth: 0,
        viewport: null,
        threeCamera
      }
    ];
  }

  async compiled(): Promise<void> {
    this.pendingCompiles--;
  }
}

test("snapshotEditor draws the editor's view once compiled, in the shape of its camera", async(t) => {
  t.after(stubProperty(globalThis, "ImageData", class {
    readonly width: number;
    readonly height: number;

    constructor(
      _data: Uint8ClampedArray,
      width: number,
      height: number
    ) {
      this.width = width;
      this.height = height;
    }
  }));
  t.after(stubProperty(globalThis, "OffscreenCanvas", class {
    #drawn = "";

    getContext() {
      return {
        putImageData: ({ width, height }: ImageData) => {
          this.#drawn = `${width}x${height}`;
        }
      };
    }

    async convertToBlob({ type }: { type: string; }): Promise<Blob> {
      return new Blob([`${type} ${this.#drawn}`]);
    }
  }));
  for (const [camera, size] of [
    [new THREE.PerspectiveCamera(50, 2), "64x32"],
    [new THREE.OrthographicCamera(-1, 1, 2, -2), "32x64"],
    [new THREE.Camera(), "64x64"]
  ] as const) {
    const rig = new THREE.Object3D();
    rig.position.x = 5;
    rig.add(camera);
    const renderer = new FakeRenderer(camera);

    const image = await snapshotEditor({
      loop: { running: true },
      nextFrame: async() => undefined,
      renderer,
      world: {
        sceneManager: {
          graph: { scene: new THREE.Scene() }
        }
      }
    } as unknown as Runtime, {
      size: 64,
      timeoutMs: 1_000
    });

    assert.equal(new TextDecoder().decode(image), `image/png ${size}`);
    assert.equal(renderer.views.length, 3);
    assert.equal(renderer.views[0].position.x, 5);
    assert.notEqual(renderer.views[0], camera);
    assert.equal(renderer.targets.at(-1), null);
  }
});
