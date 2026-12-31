// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import type { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { LightDefinition } from "../../../src/components/light/LightDefinition.ts";
import { LightComponent } from "../../../src/components/light/LightComponent.ts";
import { countDisposals } from "../../helpers/countDisposals.ts";
import { createTestWorld } from "../../helpers/scene/testWorld.ts";

function createLight(
  data: Systems.JSONObject
) {
  const actor = createTestWorld().createActor();
  const definition = new LightDefinition();
  const component = definition.create(actor, definition.parse(data));

  return { actor, definition, component };
}

describe("Components.LightDefinition", () => {
  test("parses missing or invalid fields to their defaults", () => {
    const definition = new LightDefinition();
    const defaults = {
      kind: "directional",
      color: "#ffffff",
      groundColor: "#444444",
      intensity: 1,
      distance: 0,
      decay: 2,
      angle: 60,
      penumbra: 0,
      castShadow: false,
      shadowMapSize: 1024,
      shadowBias: 0
    };

    assert.deepEqual(definition.parse({}), defaults);
    assert.deepEqual(definition.parse({ kind: "laser", color: "red", intensity: "bright" }), defaults);
  });

  test("aims a directional light along the actor's forward axis", () => {
    const { actor, component } = createLight({ kind: "directional" });
    actor.transform.local.eulerAngles = new THREE.Euler(0, Math.PI / 2, 0);
    const light = component.threeLight as THREE.DirectionalLight;
    const direction = light.target.getWorldPosition(new THREE.Vector3())
      .sub(light.getWorldPosition(new THREE.Vector3()));

    assert.strictEqual(light.parent, actor.node.object3D);
    assert.ok(direction.distanceTo(actor.transform.global.forward) < 1e-9);
  });

  test("patches the live light in place, keeping the settings given as undefined", () => {
    const { definition, component } = createLight({ kind: "point" });
    const light = component.threeLight as THREE.PointLight;
    const map = new THREE.RenderTarget(1, 1);
    light.shadow.map = map;
    const disposals = countDisposals(map);
    definition.apply(component, definition.parse({
      kind: "point",
      color: "#ff0000",
      intensity: 3,
      castShadow: true,
      shadowMapSize: 2048,
      shadowBias: -0.01
    }));
    component.configure({ intensity: undefined, distance: 12 });

    assert.strictEqual(component.threeLight, light);
    assert.strictEqual(light.color.getHexString(), "ff0000");
    assert.deepEqual([light.intensity, component.settings.intensity], [3, 3]);
    assert.deepEqual([light.distance, component.settings.distance], [12, 12]);
    assert.strictEqual(light.castShadow, true);
    assert.deepEqual(light.shadow.mapSize.toArray(), [2048, 2048]);
    assert.deepEqual([light.shadow.bias, light.shadow.map, disposals()], [-0.01, null, 1]);
  });

  test("swaps the light for another kind, and removes it once destroyed", () => {
    const { actor, definition, component } = createLight({ kind: "ambient" });
    const previous = component.threeLight;
    const disposals = countDisposals(previous);
    definition.apply(component, definition.parse({ kind: "spot", angle: 30 }));
    const spot = component.threeLight;

    assert.ok(previous instanceof THREE.AmbientLight);
    assert.ok(spot instanceof THREE.SpotLight);
    assert.strictEqual(component.kind, "spot");
    assert.deepEqual([previous.parent, disposals()], [null, 1]);
    assert.strictEqual(spot.parent, actor.node.object3D);
    assert.ok(Math.abs(spot.angle - (Math.PI / 6)) < 1e-9);

    component.actor.removeComponent(component);
    component.actor.world.sceneManager.endFrame();
    assert.strictEqual(spot.parent, null);
    assert.deepEqual([...actor.components], []);
  });

  test("captures a live light as data it parses back, colors as hex", () => {
    const component = createTestWorld().createActor().addComponentAndGet(LightComponent, {
      kind: "hemisphere",
      color: 0xff0000,
      groundColor: new THREE.Color(0, 0, 1),
      intensity: 2
    });
    const definition = new LightDefinition();
    const captured = definition.capture(component);

    assert.deepEqual([captured.color, captured.groundColor], ["#ff0000", "#0000ff"]);
    assert.deepEqual(definition.parse(captured), {
      ...definition.parse({}),
      kind: "hemisphere",
      color: "#ff0000",
      groundColor: "#0000ff",
      intensity: 2
    });
  });

  test("keeps the angle and the penumbra within what a spot light takes", () => {
    const light = createTestWorld().createActor().addComponentAndGet(LightComponent, {
      kind: "spot",
      angle: 120,
      penumbra: 2
    });
    assert.partialDeepStrictEqual(light.settings, { angle: 90, penumbra: 1 });

    light.configure({ angle: -5, penumbra: -1 });
    assert.partialDeepStrictEqual(light.settings, { angle: 0, penumbra: 0 });
  });
});
