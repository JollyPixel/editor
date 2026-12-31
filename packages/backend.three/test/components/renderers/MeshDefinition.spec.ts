// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { shaderTextureSlot } from "../../../src/assets/Shader.ts";
import { MeshDefinition } from "../../../src/components/renderers/mesh/MeshDefinition.ts";
import { MESH_GEOMETRY_DEFAULTS } from "../../../src/components/renderers/mesh/MeshGeometry.ts";
import { MeshRenderer } from "../../../src/components/renderers/mesh/MeshRenderer.ts";
import { countDisposals } from "../../helpers/countDisposals.ts";
import { recordingShader } from "../../helpers/recordingShader.ts";
import {
  createTestContext,
  createTestWorld
} from "../../helpers/scene/testWorld.ts";

function createMesh(
  data: Systems.JSONObject = {},
  assets: Record<string, unknown> = {},
  world = createTestWorld()
) {
  const actor = world.createActor("mesh");
  const definition = new MeshDefinition();
  const component = definition.create(
    actor,
    definition.parse(data),
    createTestContext(definition, assets)
  );

  return { world, actor, definition, component, mesh: component.threeMesh };
}

function standardMaterial(
  { material }: THREE.Mesh<THREE.BufferGeometry, THREE.Material>
): THREE.MeshStandardMaterial {
  assert.ok(material instanceof THREE.MeshStandardMaterial);

  return material;
}

describe("Components.MeshDefinition", () => {
  test("parses an unknown geometry kind to a unit box", () => {
    assert.deepEqual(new MeshDefinition().parse({ geometry: { kind: "teapot" } }).geometry, {
      kind: "box",
      width: 1,
      height: 1,
      depth: 1,
      widthSegments: 1,
      heightSegments: 1,
      depthSegments: 1
    });
  });

  test("creates a mesh from the geometry and material data", () => {
    const { actor, mesh } = createMesh({
      geometry: { kind: "sphere", radius: 2 },
      material: { color: "#00ff00", roughness: 0.25, opacity: 0.5 },
      castShadow: true
    });
    const material = standardMaterial(mesh);

    assert.strictEqual(mesh.parent, actor.node.object3D);
    assert.ok(mesh.geometry instanceof THREE.SphereGeometry);
    assert.strictEqual(mesh.geometry.parameters.radius, 2);
    assert.strictEqual(material.color.getHexString(), "00ff00");
    assert.strictEqual(material.roughness, 0.25);
    assert.strictEqual(material.transparent, true);
    assert.deepEqual([mesh.castShadow, mesh.receiveShadow], [true, false]);
  });

  test("builds every geometry kind, and captures it as the data it was built from", () => {
    for (const [kind, defaults] of Object.entries(MESH_GEOMETRY_DEFAULTS)) {
      const data = {
        geometry: { ...defaults, heightSegments: 3 },
        material: { color: "#00ff00", emissive: "#112233", opacity: 0.5 },
        receiveShadow: true
      };
      const { definition, component, mesh } = createMesh(data);
      const { kind: _kind, ...parameters } = definition.parse(data).geometry;

      assert.equal(mesh.geometry.type.toLowerCase(), `${kind}geometry`);
      assert.partialDeepStrictEqual(mesh.geometry, { parameters }, kind);
      assert.deepEqual(definition.parse(definition.capture(component, data)), definition.parse(data));
    }
  });

  test("rebuilds the geometry only when its parameters change", () => {
    const { definition, component, mesh } = createMesh();
    const previous = mesh.geometry;
    const disposals = countDisposals(previous);

    definition.apply(component, definition.parse({ material: { metalness: 1 } }));
    assert.strictEqual(mesh.geometry, previous);
    assert.strictEqual(standardMaterial(mesh).metalness, 1);

    definition.apply(component, definition.parse({ geometry: { kind: "box", width: 4 } }));
    assert.ok(mesh.geometry instanceof THREE.BoxGeometry);
    assert.strictEqual(mesh.geometry.parameters.width, 4);
    assert.strictEqual(disposals(), 1);
  });

  test("shares the resources of equal settings until the last mesh lets them go", () => {
    const red = { geometry: { kind: "sphere" }, material: { color: "#ff0000" } };
    const { world, definition, component, mesh } = createMesh(red);
    const right = createMesh(red, {}, world);
    const other = createMesh({ material: { color: "#00ff00" } }, {}, world);
    const shared = mesh.material;
    const disposals = countDisposals(shared);

    assert.strictEqual(right.mesh.material, shared);
    assert.strictEqual(right.mesh.geometry, mesh.geometry);
    assert.notStrictEqual(other.mesh.material, shared);

    definition.apply(component, definition.parse({ material: { color: "#0000ff" } }));
    assert.notStrictEqual(mesh.material, shared);
    assert.strictEqual(right.mesh.material, shared);
    assert.strictEqual(standardMaterial(right.mesh).color.getHexString(), "ff0000");
    assert.equal(disposals(), 0);

    right.component.actor.removeComponent(right.component);
    right.component.actor.world.sceneManager.endFrame();
    assert.equal(disposals(), 1);
  });

  test("keeps the material within its limits, merging one field at a time", () => {
    const renderer = new MeshRenderer(createTestWorld().createActor(), {
      material: { color: "#ff0000", roughness: 3, metalness: -1 }
    });
    renderer.configure({ material: { opacity: 2, emissiveIntensity: -4 } });

    assert.partialDeepStrictEqual(renderer.settings.material, {
      color: "#ff0000",
      roughness: 1,
      metalness: 0,
      opacity: 1,
      emissiveIntensity: 0
    });
  });
});

describe("Components.MeshDefinition shader slot", () => {
  test("builds the material from the uniform data and slot textures, defaults for the rest", () => {
    const map = new THREE.Texture();
    const { shader, created, material } = recordingShader({
      speed: 1,
      tint: new THREE.Color("#ffffff"),
      offset: new THREE.Vector3(1, 1, 1),
      scale: 2,
      map: new THREE.Texture()
    });
    const { mesh } = createMesh({
      uniforms: { speed: 3, tint: "#ff0000", offset: { y: 2 }, scale: "large" }
    }, { shader, [shaderTextureSlot("map")]: map });

    assert.strictEqual(mesh.material, material);
    assert.strictEqual(created[0].map, map);
    assert.deepEqual(created, [{
      speed: 3,
      tint: new THREE.Color("#ff0000"),
      offset: new THREE.Vector3(1, 2, 1),
      scale: 2,
      map
    }]);
  });

  test("apply assigns the uniform data to the live material, defaults for missing values", () => {
    const { shader, created, assigned, material } = recordingShader({
      speed: 1,
      map: new THREE.Texture()
    });
    const { definition, component, mesh } = createMesh({ uniforms: { speed: 3 } }, { shader });
    definition.apply(component, definition.parse({ castShadow: true }));

    assert.strictEqual(created.length, 1);
    assert.strictEqual(mesh.material, material);
    assert.strictEqual(mesh.castShadow, true);
    assert.deepEqual(assigned, [{ speed: 1 }]);
  });

  test("keeps frames alive while an animated shader material lives, then disposes it", () => {
    const { shader, material } = recordingShader({}, true);
    const { world, component } = createMesh({}, { shader });
    const still = createMesh({}, { shader: recordingShader().shader });
    const disposals = countDisposals(material);

    assert.deepEqual([...world.keepAlives].map((keepAlive) => keepAlive()), [true]);
    assert.strictEqual(still.world.keepAlives.size, 0);
    component.actor.removeComponent(component);
    component.actor.world.sceneManager.endFrame();
    assert.strictEqual(world.keepAlives.size, 0);
    assert.strictEqual(disposals(), 1);
  });

  test("captures the uniforms applied while its shader is not loaded", () => {
    const components = new Systems.ComponentDefinitions().register(new MeshDefinition());
    const mesh = components.create(
      createTestWorld().createActor("ball"),
      { id: "ball", type: "Mesh", data: { uniforms: { speed: 3 } }, assets: {} },
      {
        mode: "play",
        preview: false,
        resolver: { resolve: () => null as never },
        scene: {
          actor: () => null,
          component: () => null
        }
      }
    );
    assert.ok(mesh);
    components.apply(mesh, "Mesh", { uniforms: { speed: 5 } });

    assert.deepEqual(components.capture(mesh)?.data.uniforms, { speed: 5 });
  });
});
