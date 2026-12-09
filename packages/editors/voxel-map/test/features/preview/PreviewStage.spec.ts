// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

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
  #rendered: Omit<CompileCall, "done"> | null = null;

  getRenderTarget = (): THREE.RenderTarget | null => this.target;

  setRenderTarget = (
    target: THREE.RenderTarget | null
  ): void => {
    this.target = target;
  };

  getClearAlpha = (): number => 1;

  getClearColor = (
    color: THREE.Color
  ): THREE.Color => color;

  setClearColor = (): void => void 0;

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
      meshes: this.#rendered?.meshes ?? [],
      target: this.#rendered?.target ?? null,
      done
    });
    this.#rendered = null;

    return done.promise;
  }
}

function createStage() {
  const renderer = new FakeRenderer();
  const stage = new PreviewStage({
    renderer: {
      source: renderer,
      compiled: () => renderer.compiled()
    } as unknown as Systems.Renderer<THREE.WebGPURenderer>,
    environmentMap: () => null
  });

  return {
    renderer,
    stage
  };
}

function createMesh(): THREE.Mesh {
  return new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial());
}

async function settle(
  call: CompileCall,
  outcome: "resolve" | "reject" = "resolve"
): Promise<void> {
  if (outcome === "resolve") {
    call.done.resolve();
  }
  else {
    call.done.reject(new Error("device lost"));
  }
  await call.done.promise.catch(() => void 0);
  await Promise.resolve();
}

describe("PreviewStage.prepare", () => {
  it("renders pending meshes into a preview target, then waits for the compiles", () => {
    const { renderer, stage } = createStage();
    const first = createMesh();
    const second = createMesh();

    assert.equal(stage.prepare([first, second]), false);

    assert.equal(renderer.compiles.length, 1);
    const [call] = renderer.compiles;
    assert.deepEqual(call.meshes, [first, second]);
    assert.notEqual(call.target, renderer.outputTarget);
    assert.equal(call.target?.samples, 4);
    assert.equal(renderer.target, renderer.outputTarget);
    assert.equal(first.parent, null);
    assert.equal(second.parent, null);
  });

  it("reports the meshes ready once their compile settles", async() => {
    const { renderer, stage } = createStage();
    const mesh = createMesh();

    stage.prepare([mesh]);
    assert.equal(stage.prepare([mesh]), false);
    await settle(renderer.compiles[0]);

    assert.equal(stage.prepare([mesh]), true);
    assert.equal(renderer.compiles.length, 1);
  });

  it("keeps one compile in flight and starts the next for meshes left out", async() => {
    const { renderer, stage } = createStage();
    const first = createMesh();
    const second = createMesh();

    stage.prepare([first]);
    assert.equal(stage.prepare([first, second]), false);
    assert.equal(renderer.compiles.length, 1);

    await settle(renderer.compiles[0]);
    assert.equal(stage.prepare([first, second]), false);
    assert.deepEqual(renderer.compiles[1].meshes, [second]);
  });

  it("compiles a mesh again once one of its materials changes", async() => {
    const { renderer, stage } = createStage();
    const mesh = createMesh();

    stage.prepare([mesh]);
    await settle(renderer.compiles[0]);
    (mesh.material as THREE.Material).needsUpdate = true;

    assert.equal(stage.prepare([mesh]), false);
    assert.equal(renderer.compiles.length, 2);
  });

  it("warns about a failed compile and stops waiting on its meshes", async(t) => {
    const warn = t.mock.method(console, "warn", () => void 0);
    const { renderer, stage } = createStage();
    const mesh = createMesh();

    stage.prepare([mesh]);
    await settle(renderer.compiles[0], "reject");

    assert.equal(warn.mock.callCount(), 1);
    assert.equal(stage.prepare([mesh]), true);
  });

  it("compiles a mesh again once it is given another material", async() => {
    const { renderer, stage } = createStage();
    const mesh = createMesh();
    stage.prepare([mesh]);
    await settle(renderer.compiles[0]);

    mesh.material = new THREE.MeshLambertMaterial();

    assert.equal(stage.prepare([mesh]), false);
    assert.equal(renderer.compiles.length, 2);
  });
});
