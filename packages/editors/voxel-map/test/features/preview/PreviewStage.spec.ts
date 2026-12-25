// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import type { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { PreviewStage } from "../../../src/features/preview/PreviewStage.ts";

interface CompileCall {
  meshes: THREE.Object3D[];
  target: THREE.RenderTarget | null;
  done: PromiseWithResolvers<void>;
}

class FakeRenderer {
  readonly compiles: CompileCall[] = [];
  readonly outputTarget = new THREE.RenderTarget(1, 1);
  target: THREE.RenderTarget | null = this.outputTarget;
  autoClear = false;
  #rendered: Omit<CompileCall, "done"> = {
    meshes: [],
    target: null
  };

  getRenderTarget = () => this.target;
  setRenderTarget = (target: THREE.RenderTarget | null) => {
    this.target = target;
  };

  getClearAlpha = () => 1;
  getClearColor = (color: THREE.Color) => color;
  setClearColor = () => void 0;

  render(
    scene: THREE.Scene
  ): void {
    this.#rendered = {
      meshes: scene.children.filter((child) => child instanceof THREE.Mesh),
      target: this.target
    };
  }

  compiled(): Promise<void> {
    const done = Promise.withResolvers<void>();
    this.compiles.push({
      ...this.#rendered,
      done
    });

    return done.promise;
  }

  async settle(
    index: number,
    error?: Error
  ): Promise<void> {
    const { done } = this.compiles[index];
    if (error === undefined) {
      done.resolve();
    }
    else {
      done.reject(error);
    }
    await done.promise.catch(() => void 0);
    await Promise.resolve();
  }
}

function setup() {
  const renderer = new FakeRenderer();
  const [first, second] = [1, 2].map(
    () => new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial())
  );

  return {
    renderer,
    first,
    second,
    stage: new PreviewStage({
      renderer: {
        source: renderer,
        compiled: () => renderer.compiled()
      } as unknown as Systems.Renderer<THREE.WebGPURenderer>,
      environmentMap: () => null
    })
  };
}

describe("PreviewStage.prepare", () => {
  it("renders pending meshes into a preview target, then waits for the compiles", async() => {
    const { renderer, stage, first, second } = setup();

    assert.equal(stage.prepare([first, second]), false);

    const [call] = renderer.compiles;
    assert.deepEqual(call.meshes, [first, second]);
    assert.notEqual(call.target, renderer.outputTarget);
    assert.equal(call.target?.samples, 4);
    assert.equal(renderer.target, renderer.outputTarget);
    assert.deepEqual([first.parent, second.parent], [null, null]);

    assert.equal(stage.prepare([first, second]), false);
    await renderer.settle(0);
    assert.equal(stage.prepare([first, second]), true);
    assert.equal(renderer.compiles.length, 1);
  });

  it("keeps one compile in flight and starts the next for meshes left out", async() => {
    const { renderer, stage, first, second } = setup();

    stage.prepare([first]);
    assert.equal(stage.prepare([first, second]), false);
    assert.equal(renderer.compiles.length, 1);

    await renderer.settle(0);
    assert.equal(stage.prepare([first, second]), false);
    assert.deepEqual(renderer.compiles[1].meshes, [second]);
  });

  it("compiles a mesh again once its material changes or is replaced", async() => {
    const { renderer, stage, first } = setup();
    const material = new THREE.MeshLambertMaterial();
    first.material = material;
    stage.prepare([first]);
    await renderer.settle(0);

    material.needsUpdate = true;
    assert.equal(stage.prepare([first]), false);
    await renderer.settle(1);

    first.material = new THREE.MeshLambertMaterial();
    assert.equal(stage.prepare([first]), false);
    assert.equal(renderer.compiles.length, 3);
  });

  it("warns about a failed compile and stops waiting on its meshes", async(t) => {
    const warn = t.mock.method(console, "warn", () => void 0);
    const { renderer, stage, first } = setup();

    stage.prepare([first]);
    await renderer.settle(0, new Error("device lost"));

    assert.equal(warn.mock.callCount(), 1);
    assert.equal(stage.prepare([first]), true);
  });
});
