// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { ActorComponent, Systems } from "@jolly-pixel/ecs";
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  shaderFields,
  type ShaderUniformValues
} from "../../../src/assets/Shader.ts";
import { MeshDefinition } from "../../../src/components/renderers/mesh/MeshDefinition.ts";
import { MeshRenderer } from "../../../src/components/renderers/mesh/MeshRenderer.ts";
import { countDisposals } from "../../helpers/countDisposals.ts";
import { recordingShader } from "../../helpers/recordingShader.ts";
import { createTestWorld } from "../../helpers/scene/testWorld.ts";

class Terrain extends ActorComponent {
  readonly fieldOutputs = {
    height: "Height"
  };
  field = createField();

  fieldAt(
    height: number
  ): Systems.ScalarField | null {
    return height === 2 ? this.field : null;
  }
}

function createField(): Systems.ScalarField {
  return {
    data: new Uint8Array([0, 255]),
    width: 2,
    height: 1,
    originX: -1,
    originZ: 0,
    sizeX: 2,
    sizeZ: 1
  };
}

function createSurface() {
  const { shader, assigned } = recordingShader({
    banks: new THREE.Texture(),
    banksU: new THREE.Vector4(),
    banksV: new THREE.Vector4(),
    tint: new THREE.Color()
  });

  return {
    shader,
    assigned,
    read: (): ShaderUniformValues => Object.assign({}, shader.uniforms, ...assigned)
  };
}

function render(
  mesh: MeshRenderer
): void {
  Reflect.apply(mesh.threeMesh.onBeforeRender, mesh.threeMesh, []);
}

function createWater() {
  const world = createTestWorld();
  const island = world.createActor("island");
  const terrain = new Terrain({ actor: island, typeName: "Terrain" });
  const connection = { connected: true };
  island.node.object3D.matrixWorld.makeTranslation(4, 1, -3);

  function addMesh() {
    const surface = createSurface();
    const mesh = new MeshRenderer(world.createActor("water"), {
      shader: surface.shader,
      fields: {
        field: (name) => (connection.connected && name === "banks" ?
          { source: terrain, output: "height" } :
          null)
      }
    });
    mesh.threeMesh.matrixWorld.makeTranslation(0, 3, 0);
    render(mesh);

    return { ...surface, mesh };
  }

  return { addMesh, connection, island, terrain };
}

describe("MeshRenderer fields", () => {
  test("lists a texture with two Vector4 uniforms that share its name", () => {
    assert.deepEqual(shaderFields(createSurface().shader), [
      { texture: "banks", u: "banksU", v: "banksV" }
    ]);
    assert.deepEqual(shaderFields(recordingShader({
      map: new THREE.Texture(),
      mapU: new THREE.Vector4(),
      mapV: new THREE.Vector2()
    }).shader), []);
  });

  test("maps world positions to the field of the source and writes only on a change", () => {
    const { addMesh, island, terrain } = createWater();
    const { mesh, assigned, read } = addMesh();
    render(mesh);
    const { banks, banksU, banksV } = read();

    assert.ok(banks instanceof THREE.DataTexture);
    assert.strictEqual(banks.image.data, terrain.field.data);
    assert.deepEqual(banksU, new THREE.Vector4(0.5, 0, 0, -1.5));
    assert.ok(new THREE.Vector4(0, 0, 1, 3).equals(banksV as THREE.Vector4));
    assert.strictEqual(assigned.length, 1);

    island.node.object3D.matrixWorld.makeTranslation(6, 1, -3);
    render(mesh);
    assert.strictEqual(read().banks, banks);
    assert.deepEqual(read().banksU, new THREE.Vector4(0.5, 0, 0, -2.5));
  });

  test("samples the component bound in the scene file", () => {
    const world = createTestWorld();
    const terrain = new Terrain({ actor: world.createActor("island"), typeName: "Terrain" });
    const { shader, read } = createSurface();
    const mesh = new Systems.ComponentDefinitions().register(new MeshDefinition()).create(
      world.createActor("water"),
      {
        id: "surface",
        type: "Mesh",
        data: {},
        assets: { shader: { id: "water", kind: "shader" } },
        bindings: { banks: { component: "terrain", output: "height" } }
      },
      {
        mode: "play",
        preview: false,
        resolver: { resolve: <TValue>() => shader as TValue },
        scene: {
          actor: () => null,
          component: (id) => (id === "terrain" ? terrain : null)
        }
      }
    );
    assert.ok(mesh instanceof MeshRenderer);
    mesh.threeMesh.matrixWorld.makeTranslation(0, 2, 0);
    render(mesh);

    const { banks } = read();
    assert.ok(banks instanceof THREE.DataTexture);
    assert.strictEqual(banks.image.data, terrain.field.data);
  });

  test("keeps the field while other uniforms change, and restores the authored ones without it", () => {
    const { addMesh, connection, island } = createWater();
    const { mesh, shader, read } = addMesh();
    const { banks, banksU } = read();
    const disposals = countDisposals(banks);
    const authored = new THREE.Vector4(9, 9, 9, 9);
    mesh.assignUniforms({ tint: new THREE.Color("#ff0000"), banksU: authored });
    render(mesh);

    assert.deepEqual(read().tint, new THREE.Color("#ff0000"));
    assert.strictEqual(read().banks, banks);
    assert.deepEqual(read().banksU, banksU);
    assert.strictEqual(disposals(), 0);

    connection.connected = false;
    render(mesh);
    assert.strictEqual(read().banks, shader.uniforms.banks);
    assert.deepEqual(read().banksU, authored);
    assert.strictEqual(disposals(), 1);

    connection.connected = true;
    render(mesh);
    assert.ok(read().banks instanceof THREE.DataTexture);
    island.node.object3D.matrixWorld.makeScale(1, 0, 1);
    render(mesh);
    assert.strictEqual(read().banks, shader.uniforms.banks);
  });

  test("shares one texture per snapshot until the last mesh lets it go", () => {
    const { addMesh, terrain } = createWater();
    const left = addMesh();
    const right = addMesh();
    const { banks } = left.read();
    const disposals = countDisposals(banks);
    assert.strictEqual(right.read().banks, banks);

    terrain.field = createField();
    render(left.mesh);
    assert.notStrictEqual(left.read().banks, banks);
    assert.strictEqual(disposals(), 0);
    right.mesh.actor.removeComponent(right.mesh);
    right.mesh.actor.world.sceneManager.endFrame();
    assert.strictEqual(disposals(), 1);
  });
});
