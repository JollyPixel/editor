// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { KeyLightShadow } from "#src/scene/KeyLightShadow.ts";

function createShadow(
  ...position: THREE.Vector3Tuple
) {
  const light = new THREE.DirectionalLight();
  const caster = new THREE.Mesh(
    new THREE.BoxGeometry(2, 2, 2),
    new THREE.MeshStandardMaterial({ map: new THREE.Texture() })
  );
  caster.position.set(...position);
  const casters = [caster];
  const shadow = new KeyLightShadow({
    light,
    casters: () => casters
  });
  shadow.aim([4, 6, 5]);

  return {
    light,
    shadow,
    caster,
    casters,
    redraws(): boolean {
      light.shadow.needsUpdate = false;
      shadow.update();

      return light.shadow.needsUpdate;
    }
  };
}

describe("KeyLightShadow", () => {
  test("switches with the shadow intensity, never with what the materials compile against", () => {
    const { light, shadow } = createShadow(0, 1, 0);

    for (const enabled of [false, true, false]) {
      shadow.enabled = enabled;
      assert.deepEqual([light.castShadow, light.shadow.intensity], [true, enabled ? 1 : 0]);
    }
  });

  test("fits the shadow camera around the casters without turning the light", () => {
    const { light, shadow } = createShadow(3, 1, 3);
    shadow.enabled = true;
    shadow.update();

    const { near, far, right, top } = light.shadow.camera;
    const radius = Math.sqrt(3);
    const direction = light.position.clone().sub(light.target.position);
    const distance = direction.length();
    assert.deepEqual(light.target.position.toArray(), [3, 1, 3]);
    assert.ok(direction.normalize().distanceTo(new THREE.Vector3(4, 6, 5).normalize()) < 1e-9);
    assert.ok(right >= radius && top >= radius);
    assert.ok(near <= distance - radius && far >= distance + radius);
  });

  test("redraws the shadow map once per change of a caster, the light or an invalidation", () => {
    const { shadow, caster, casters, redraws } = createShadow(0, 1, 0);
    assert.equal(redraws(), false, "disabled");

    const changes: [string, () => void][] = [
      ["enabled", () => {
        shadow.enabled = true;
      }],
      ["moved", () => {
        caster.rotation.y = 1;
      }],
      ["reshaped", () => {
        caster.geometry = new THREE.BoxGeometry(1, 3, 1);
      }],
      ["repainted", () => {
        assert.ok(caster.material.map);
        caster.material.map.needsUpdate = true;
      }],
      ["aimed", () => shadow.aim([0, 8, 1])],
      ["invalidated", () => shadow.invalidate()],
      ["removed", () => casters.pop()]
    ];
    for (const [name, change] of changes) {
      change();
      assert.equal(redraws(), true, name);
      assert.equal(redraws(), false, `${name}, once`);
    }

    shadow.aim([0, 8, 1]);
    shadow.enabled = true;
    assert.equal(redraws(), false, "same direction and state");
  });
});
