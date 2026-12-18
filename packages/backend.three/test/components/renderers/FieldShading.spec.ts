// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { ActorComponent, Systems } from "@jolly-pixel/ecs";
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  shaderFields,
  type Shader,
  type ShaderUniformValues
} from "../../../src/assets/Shader.ts";
import { MeshDefinition } from "../../../src/components/renderers/mesh/MeshDefinition.ts";
import { MeshRenderer } from "../../../src/components/renderers/mesh/MeshRenderer.ts";
import { createComponentFile } from "../../helpers/scene/sceneFile.ts";
import { createThreeSceneSetup } from "../../helpers/scene/threeSceneSetup.ts";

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

function createShader() {
  const assigned: ShaderUniformValues[] = [];
  const shader: Shader = {
    uniforms: {
      banks: new THREE.Texture(),
      banksU: new THREE.Vector4(),
      banksV: new THREE.Vector4(),
      tint: new THREE.Color()
    },
    createMaterial: () => {
      return {
        animated: false,
        material: new THREE.MeshBasicMaterial(),
        assign: (values) => assigned.push(values)
      };
    }
  };

  return {
    shader,
    read(): ShaderUniformValues {
      return Object.assign({}, shader.uniforms, ...assigned);
    },
    get writes(): number {
      return assigned.length;
    }
  };
}

function createWater() {
  const { world } = createThreeSceneSetup();
  const island = world.createActor("island");
  const terrain = new Terrain({
    actor: island,
    typeName: "Terrain"
  });
  const connection = {
    connected: true
  };
  const fields: Systems.ScalarFieldReader = {
    field: (name) => (connection.connected && name === "banks" ? {
      source: terrain,
      output: "height"
    } : null)
  };
  island.node.object3D.matrixWorld.makeTranslation(4, 1, -3);

  function addMesh(
    name: string
  ) {
    const surface = createShader();
    const mesh = new MeshRenderer(world.createActor(name), {
      shader: surface.shader,
      fields
    });
    mesh.threeMesh.matrixWorld.makeTranslation(0, 3, 0);

    return {
      mesh,
      surface,
      render: () => {
        Reflect.apply(mesh.threeMesh.onBeforeRender, mesh.threeMesh, []);
      }
    };
  }

  return {
    addMesh,
    connection,
    island,
    terrain
  };
}

function countDisposals(
  texture: unknown
) {
  assert.ok(texture instanceof THREE.DataTexture);
  const disposals = { count: 0 };
  texture.addEventListener("dispose", () => {
    disposals.count++;
  });

  return disposals;
}

describe("shaderFields", () => {
  test("lists a texture with two Vector4 uniforms that share its name", () => {
    const { shader } = createShader();

    assert.deepEqual(shaderFields(shader), [{
      texture: "banks",
      u: "banksU",
      v: "banksV"
    }]);
    assert.deepEqual(shaderFields({
      uniforms: {
        map: new THREE.Texture(),
        mapU: new THREE.Vector4(),
        mapV: new THREE.Vector2()
      }
    }), []);
  });
});

describe("MeshRenderer fields", () => {
  test("maps world positions to the field of the source and writes only on a change", () => {
    const { addMesh, island, terrain } = createWater();
    const { surface, render } = addMesh("water");
    render();
    render();

    const { banks, banksU, banksV } = surface.read();
    assert.ok(banks instanceof THREE.DataTexture);
    assert.strictEqual(banks.image.data, terrain.field.data);
    assert.ok(new THREE.Vector4(0.5, 0, 0, -1.5).equals(banksU as THREE.Vector4));
    assert.ok(new THREE.Vector4(0, 0, 1, 3).equals(banksV as THREE.Vector4));
    assert.strictEqual(surface.writes, 1);

    island.node.object3D.matrixWorld.makeTranslation(6, 1, -3);
    render();

    assert.strictEqual(surface.read().banks, banks);
    assert.ok(new THREE.Vector4(0.5, 0, 0, -2.5).equals(surface.read().banksU as THREE.Vector4));
  });

  test("samples the component bound in the scene file", () => {
    const { world } = createThreeSceneSetup();
    const terrain = new Terrain({
      actor: world.createActor("island"),
      typeName: "Terrain"
    });
    const { shader, read } = createShader();
    const mesh = new Systems.ComponentDefinitions().register(new MeshDefinition()).create(
      world.createActor("water"),
      {
        ...createComponentFile("surface", "Mesh"),
        assets: { shader: { id: "water", kind: "shader" } },
        bindings: { banks: { component: "terrain", output: "height" } }
      },
      {
        mode: "play",
        preview: false,
        resolver: { resolve: <TValue>() => shader as TValue },
        components: { component: (id) => (id === "terrain" ? terrain : null) }
      }
    );
    assert.ok(mesh instanceof MeshRenderer);
    mesh.threeMesh.matrixWorld.makeTranslation(0, 2, 0);

    Reflect.apply(mesh.threeMesh.onBeforeRender, mesh.threeMesh, []);

    const { banks } = read();
    assert.ok(banks instanceof THREE.DataTexture);
    assert.strictEqual(banks.image.data, terrain.field.data);
  });

  test("keeps the field and its texture while other uniforms change", () => {
    const { addMesh } = createWater();
    const { mesh, surface, render } = addMesh("water");
    render();
    const { banks, banksU } = surface.read();
    const disposals = countDisposals(banks);

    mesh.assignUniforms({
      tint: new THREE.Color("#ff0000"),
      banksU: new THREE.Vector4(9, 9, 9, 9)
    });
    render();

    assert.deepEqual(surface.read().tint, new THREE.Color("#ff0000"));
    assert.strictEqual(surface.read().banks, banks);
    assert.deepEqual(surface.read().banksU, banksU);
    assert.strictEqual(disposals.count, 0);
  });

  test("goes back to the latest authored uniforms when the field is gone", () => {
    const { addMesh, connection, island } = createWater();
    const { mesh, surface, render } = addMesh("water");
    render();
    const disposals = countDisposals(surface.read().banks);
    const authored = new THREE.Vector4(1, 0, 0, 0);
    mesh.assignUniforms({ banksU: authored });

    connection.connected = false;
    render();

    assert.strictEqual(surface.read().banks, surface.shader.uniforms.banks);
    assert.deepEqual(surface.read().banksU, authored);
    assert.strictEqual(disposals.count, 1);

    connection.connected = true;
    render();
    assert.ok(surface.read().banks instanceof THREE.DataTexture);

    island.node.object3D.matrixWorld.makeScale(1, 0, 1);
    render();
    assert.strictEqual(surface.read().banks, surface.shader.uniforms.banks);
  });

  test("shares one texture per snapshot until the last mesh lets it go", () => {
    const { addMesh, terrain } = createWater();
    const left = addMesh("left");
    const right = addMesh("right");
    left.render();
    right.render();
    const { banks } = left.surface.read();
    const disposals = countDisposals(banks);
    assert.strictEqual(right.surface.read().banks, banks);

    terrain.field = createField();
    left.render();
    assert.notStrictEqual(left.surface.read().banks, banks);
    assert.strictEqual(disposals.count, 0);

    right.mesh.destroy();
    assert.strictEqual(disposals.count, 1);
  });
});
