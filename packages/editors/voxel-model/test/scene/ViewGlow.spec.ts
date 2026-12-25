// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import type BloomNode from "three/addons/tsl/display/BloomNode.js";
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import {
  ViewGlow,
  type GlowTarget
} from "#src/scene/ViewGlow.ts";
import { ViewSettingsStore } from "#src/state/index.ts";

describe("ViewGlow", () => {
  test("runs the glow pass only while a material glows", () => {
    const target: GlowTarget = { postProcessing: null };
    let glows = false;
    const glow = new ViewGlow({
      target,
      view: new ViewSettingsStore(new Preferences()),
      glows: () => glows
    });

    assert.equal(target.postProcessing, null);
    glows = true;
    glow.update();
    assert.notEqual(target.postProcessing, null);
    glows = false;
    glow.update();
    assert.equal(target.postProcessing, null);
  });

  test("keeps one pass and turns its strength off with the glow setting", () => {
    const target: GlowTarget = { postProcessing: null };
    const view = new ViewSettingsStore(new Preferences());
    const glow = new ViewGlow({ target, view, glows: () => true });
    const pass = target.postProcessing;
    const output = pass?.({
      scene: new THREE.Scene(),
      camera: new THREE.PerspectiveCamera()
    } as unknown as Parameters<typeof pass>[0]);
    const { bNode } = output as unknown as { bNode: BloomNode; };
    const { strength } = bNode as unknown as { strength: THREE.UniformNode<"float", number>; };

    assert.equal(strength.value, 1);
    view.update({ glow: false });
    assert.equal(strength.value, 0);
    assert.ok(target.postProcessing === pass);
    glow.dispose();
    assert.equal(target.postProcessing, null);
  });
});
