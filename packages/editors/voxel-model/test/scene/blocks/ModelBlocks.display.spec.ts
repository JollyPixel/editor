// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { createModelFixture } from "../../fixtures/model.ts";

describe("ModelBlocks visibility", () => {
  test("showOnly hides every other block in a single visibility change", () => {
    const fixture = createModelFixture();
    const arm = fixture.addBlock({ name: "Arm" });
    const hand = fixture.addBlock({ name: "Hand" });
    const body = fixture.addBlock({ name: "Body" });
    fixture.blocks.changeVisibility([hand.uuid], false);
    const changes: (readonly string[])[] = [];
    fixture.blocks.subscribe("blockVisibilityChanged", (uuids) => {
      changes.push(uuids);
    });

    fixture.blocks.showOnly([hand.uuid]);

    assert.deepEqual(
      [arm, hand, body].map((block) => block.visible),
      [false, true, false]
    );
    assert.deepEqual(changes, [[arm.uuid, hand.uuid, body.uuid]]);
  });
});

describe("ModelBlocks textures", () => {
  test("applies the shared texture to existing and future blocks", () => {
    const fixture = createModelFixture();
    const existing = fixture.addBlock();
    const texture = new THREE.Texture();

    fixture.blocks.texture = texture;
    const future = fixture.addBlock();

    assert.equal(existing.texture, texture);
    assert.equal(future.texture, texture);
  });
});

describe("ModelBlocks shading", () => {
  test("gives existing and future blocks of the same surface one shader cache key", () => {
    const fixture = createModelFixture();
    const existing = fixture.addBlock();

    fixture.blocks.lit = false;
    const future = fixture.addBlock();

    assert.equal(fixture.blocks.lit, false);
    assert.equal(
      existing.mesh.material.customProgramCacheKey(),
      future.mesh.material.customProgramCacheKey()
    );
  });
});
