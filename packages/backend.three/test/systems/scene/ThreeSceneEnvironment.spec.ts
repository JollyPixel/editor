// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { color } from "three/tsl";
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import type { BakedRoomEnvironment } from "../../../src/rendering/environment/BakedRoomEnvironment.ts";
import { ThreeSceneEnvironment } from "../../../src/scene/ThreeSceneEnvironment.ts";
import { ThreeSceneGraph } from "../../../src/scene/ThreeSceneGraph.ts";
import { createTestWorld } from "../../helpers/scene/testWorld.ts";

// CONSTANTS
const kLinear = { kind: "linear", color: "#ffffff", near: 2, far: 40 } as const;
const kGlow = { strength: 1, radius: 0.4 };

function createEnvironment() {
  const graph = new ThreeSceneGraph();
  const { scene } = graph;
  const output = {
    toneMapping: THREE.NoToneMapping as THREE.ToneMapping,
    toneMappingExposure: 1
  };
  const room = new THREE.CubeRenderTarget(1);
  const environment = new ThreeSceneEnvironment(
    graph,
    createTestWorld({ renderer: { source: output } }) as any,
    { room: { createRenderTarget: () => room } as unknown as BakedRoomEnvironment }
  );

  return {
    graph,
    scene,
    environment,
    output,
    room,
    apply(
      overrides: Partial<Systems.EnvironmentFile>
    ): Systems.EnvironmentFile {
      const file: Systems.EnvironmentFile = {
        ...Systems.ENVIRONMENT_PRESETS.default,
        reflections: { kind: "none", intensity: 1 },
        ...overrides
      };
      environment.apply(file);

      return file;
    }
  };
}

describe("Systems.ThreeSceneEnvironment", () => {
  test("keeps one glow post-processing while its settings change, none without glow", () => {
    const { graph, apply } = createEnvironment();
    apply({ glow: kGlow });
    const glow = graph.postProcessing;
    apply({ glow: { strength: 2, radius: 0.1 } });
    assert.strictEqual(typeof glow, "function");
    assert.strictEqual(graph.postProcessing, glow);

    apply({ glow: null });
    assert.strictEqual(graph.postProcessing, null);
  });

  test("places the sun from its azimuth toward +X and its elevation, around its center", () => {
    const { environment, apply } = createEnvironment();
    const { sun } = environment;
    for (const [azimuth, elevation, expected] of [
      [90, 0, [1, 0, 0]],
      [0, 0, [0, 0, 1]],
      [0, 90, [0, 1, 0]]
    ] as const) {
      apply({ sun: { color: "#ffffff", intensity: 2, azimuth, elevation } });
      const direction = environment.copySunDirectionTo(new THREE.Vector3());

      assert.ok(direction.distanceTo(new THREE.Vector3(...expected)) < 1e-6);
      assert.ok(sun.position.clone().normalize().distanceTo(direction) < 1e-6);
    }
    assert.strictEqual(sun.intensity, 2);
    assert.deepEqual(sun.target.position.toArray(), [0, 0, 0]);

    environment.aimSun({ x: 5, y: 0, z: 0 }, 10);
    assert.ok(sun.position.distanceTo({ x: 5, y: 10, z: 0 }) < 1e-6);
    assert.deepEqual(sun.target.position.toArray(), [5, 0, 0]);
    apply({ sun: null });
    assert.strictEqual(sun.intensity, 0);
  });

  test("keeps one sky node per kind while the sun moves", () => {
    const { scene, apply } = createEnvironment();
    const { sun } = Systems.ENVIRONMENT_PRESETS.day;
    assert.ok(sun !== null);
    const nodes = (["day", "night"] as const).map((kind) => {
      apply({ sky: { kind }, sun });
      const sky = scene.backgroundNode;
      apply({ sky: { kind }, sun: { ...sun, azimuth: sun.azimuth + 30 } });
      assert.ok(sky);
      assert.strictEqual(scene.backgroundNode, sky);

      return sky;
    });

    assert.notStrictEqual(nodes[0], nodes[1]);
  });

  test("draws the fallback sky only while the file has no sky, keeping one sky color", () => {
    const { scene, environment, apply } = createEnvironment();
    const fallback = color("#123456");
    apply({ sky: { kind: "none" } });
    environment.fallbackSky = fallback;
    assert.strictEqual(scene.backgroundNode, fallback);

    apply({ sky: { kind: "color", color: "#102030" } });
    const { background } = scene;
    apply({ sky: { kind: "color", color: "#405060" } });
    assert.strictEqual(scene.backgroundNode, null);
    assert.ok(background instanceof THREE.Color);
    assert.strictEqual(scene.background, background);
    assert.strictEqual(background.getHexString(), "405060");

    apply({ sky: { kind: "none" } });
    assert.strictEqual(scene.backgroundNode, fallback);
  });

  test("updates the scene fog in place until its kind changes", () => {
    const { scene, apply } = createEnvironment();
    apply({ fog: kLinear });
    const linear = scene.fog;
    apply({ fog: { kind: "linear", color: "#102030", near: 4, far: 80 } });
    assert.ok(linear instanceof THREE.Fog);
    assert.strictEqual(scene.fog, linear);
    assert.deepEqual([linear.color.getHexString(), linear.near, linear.far], ["102030", 4, 80]);

    apply({ fog: { kind: "exp2", color: "#ffffff", density: 0.05 } });
    assert.ok(scene.fog instanceof THREE.FogExp2);
    assert.strictEqual(scene.fog.density, 0.05);
    apply({ fog: kLinear });
    assert.strictEqual(scene.fog, linear);
  });

  test("exposes everything it applied until disposed", () => {
    const { graph, scene, environment, output, room, apply } = createEnvironment();
    const file = apply({
      sky: { kind: "color", color: "#102030" },
      fog: kLinear,
      glow: kGlow,
      toneMapping: { kind: "aces", exposure: 0.9 },
      reflections: { kind: "room", intensity: 0.5 }
    });

    assert.strictEqual(graph.environment, file);
    assert.ok(scene.fog && graph.postProcessing);
    assert.deepEqual([scene.environment, scene.environmentIntensity], [room.texture, 0.5]);
    assert.deepEqual(output, {
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposure: 0.9
    });

    environment.dispose();
    assert.partialDeepStrictEqual(scene, {
      children: [],
      background: null,
      fog: null,
      environment: null,
      environmentIntensity: 1
    });
    assert.deepEqual([graph.environment, graph.postProcessing], [null, null]);
    assert.deepEqual(output, { toneMapping: THREE.NoToneMapping, toneMappingExposure: 1 });
  });
});
