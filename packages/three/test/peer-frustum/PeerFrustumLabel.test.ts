// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { PeerFrustumLabel } from "#src/peer-frustum/PeerFrustumLabel.ts";
import { spriteContext } from "../fixtures/canvas.ts";

describe("color", () => {
  test("redraws the name in the new color", () => {
    const label = new PeerFrustumLabel({
      displayName: "Bob",
      color: "#000000"
    });

    label.color = "#00ff00";

    assert.strictEqual(
      spriteContext(label).fillStyle,
      new THREE.Color("#00ff00").getStyle()
    );
  });
});

describe("size", () => {
  test("fits the sprite width to the name and keeps its height", () => {
    const label = new PeerFrustumLabel({
      displayName: "Al",
      color: "#43aa8b"
    });
    const { x: shortWidth, y: height } = label.scale;

    label.displayName = "GuismoJames";

    assert.ok(label.scale.x > shortWidth);
    assert.strictEqual(label.scale.y, height);
    assert.strictEqual(spriteContext(label).lastFillText, "GuismoJames");
  });

  test("shortens a name past the width cap with an ellipsis", () => {
    const label = new PeerFrustumLabel({
      displayName: "a".repeat(60),
      color: "#43aa8b",
      showNameBox: true
    });
    const cappedWidth = label.scale.x;

    label.displayName = "a".repeat(200);

    assert.match(spriteContext(label).lastFillText, /^a+…$/);
    assert.strictEqual(label.scale.x, cappedWidth);
  });

  test("widens the sprite by the chip padding when showNameBox turns on", () => {
    const label = new PeerFrustumLabel({
      displayName: "Ivan",
      color: "#43aa8b"
    });
    const textWidth = label.scale.x;

    label.showNameBox = true;

    assert.ok(label.scale.x > textWidth);
    assert.strictEqual(spriteContext(label).lastFillText, "Ivan");
  });
});

describe("name box", () => {
  test("writes dark text on a light color and white text on a dark one", () => {
    const label = new PeerFrustumLabel({
      displayName: "Judy",
      color: "#f9c74f",
      showNameBox: true
    });
    assert.strictEqual(spriteContext(label).fillStyle, "#141414");

    label.color = "#277da1";
    assert.strictEqual(spriteContext(label).fillStyle, "#ffffff");
  });
});

describe("watcherColors", () => {
  test("draws one dot per watcher and widens the label for them", () => {
    const label = new PeerFrustumLabel({
      displayName: "Niaj",
      color: "#277da1",
      showNameBox: true
    });
    const alone = label.scale.x;

    label.watcherColors = ["#f94144", "#90be6d"];

    assert.strictEqual(spriteContext(label).arcCallCount, 2);
    assert.ok(label.scale.x > alone);
    assert.deepEqual(label.watcherColors, ["#f94144", "#90be6d"]);
  });
});
