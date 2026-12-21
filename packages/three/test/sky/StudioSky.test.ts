// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { StudioSky } from "#src/index.ts";

function colors(
  sky: StudioSky
): string[] {
  const found: string[] = [];
  sky.node.traverse((node) => {
    if ("value" in node && node.value instanceof THREE.Color) {
      found.push(node.value.getHexString());
    }
  });

  return found;
}

describe("backdrop", () => {
  test("repaints the same node", () => {
    const sky = new StudioSky("dark");
    const { node } = sky;

    sky.backdrop = "light";

    assert.strictEqual(sky.backdrop, "light");
    assert.strictEqual(sky.node, node);
    assert.ok(colors(sky).length > 0);
    assert.deepEqual(colors(sky), colors(new StudioSky("light")));
    assert.notDeepEqual(colors(sky), colors(new StudioSky("dark")));
  });
});
