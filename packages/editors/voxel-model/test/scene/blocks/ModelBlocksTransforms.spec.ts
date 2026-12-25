// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import {
  BlockTransform,
  type BlockTransformJSON
} from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import {
  assertCloseTo,
  at
} from "../../fixtures/blocks.ts";
import { createModelFixture } from "../../fixtures/model.ts";

function createPair(
  parentTransform: Partial<BlockTransformJSON>,
  childTransform: Partial<BlockTransformJSON> = {},
  nested = true
) {
  const fixture = createModelFixture();
  const parent = fixture.addBlock({ transform: BlockTransform.create(parentTransform) });
  const child = fixture.addBlock({
    parentId: nested ? parent.uuid : null,
    transform: BlockTransform.create(childTransform)
  });
  const commands: string[] = [];
  fixture.document.on("change", ({ command }) => commands.push(command.action));
  fixture.scene.updateMatrixWorld(true);

  return { ...fixture, parent, child, commands };
}

describe("ModelBlocks transforms", () => {
  test("applyTransform moves a view without touching the document, and says so", () => {
    const { blocks, document, parent, commands } = createPair({});
    const applied: string[] = [];
    blocks.on("transformApplied", (uuid) => applied.push(uuid));

    blocks.applyTransform(parent.uuid, at(7));

    assert.equal(parent.position.x, 7);
    assert.deepEqual(applied, [parent.uuid]);
    assert.deepEqual(commands, []);
    assert.equal(document.tree.nodes.block(parent.uuid)?.transform.position.x, 0);
  });

  test("under keeps the world pose and size of a block placed under a turned, scaled parent", () => {
    const { blocks, document, scene, parent, child } = createPair({
      position: { x: 10, y: 0, z: 0 },
      rotation: { x: 0, y: Math.PI / 2, z: 0 },
      scale: { x: 2, y: 2, z: 2 }
    }, {
      position: { x: 1, y: 2, z: 3 },
      pivotOffset: { x: 0, y: 1, z: 0 }
    }, false);
    const rotation = child.node.getWorldQuaternion(new THREE.Quaternion());

    const transform = blocks.under(child.uuid, parent.uuid);
    document.move(child.uuid, parent.uuid, {
      transforms: [{ id: child.uuid, transform }]
    });
    scene.updateMatrixWorld(true);

    assert.equal(child.node.parent, parent.node);
    assert.deepEqual(transform.scale, { x: 0.5, y: 0.5, z: 0.5 });
    assertCloseTo(child.worldPosition, [1, 2, 3]);
    assertCloseTo(child.mesh.getWorldScale(new THREE.Vector3()), [1, 1, 1]);
    assert.ok(child.node.getWorldQuaternion(new THREE.Quaternion()).angleTo(rotation) < 1e-6);
    assertCloseTo(blocks.under(child.uuid, null).position, [1, 2, 3]);
  });

  test("a block's scale carries its children around its pivot, along its own axes", () => {
    const kStretched = { scale: { x: 3, y: 1, z: 1 } };
    const cases: {
      title: string;
      parent: Partial<BlockTransformJSON>;
      child: Partial<BlockTransformJSON>;
      pivot: [number, number, number];
      center?: [number, number, number];
      scale: [number, number, number];
    }[] = [
      {
        title: "uniform",
        parent: { pivotOffset: { x: 1, y: 0, z: 0 }, scale: { x: 2, y: 2, z: 2 } },
        child: { position: { x: 1, y: 0, z: 0 }, pivotOffset: { x: 0, y: 0.5, z: 0 } },
        pivot: [2, 0, 0],
        center: [2, -1, 0],
        scale: [2, 2, 2]
      },
      {
        title: "per axis",
        parent: kStretched,
        child: { position: { x: 1, y: 1, z: 1 } },
        pivot: [3, 1, 1],
        scale: [3, 1, 1]
      },
      {
        title: "turned child",
        parent: kStretched,
        child: { position: { x: 1, y: 0, z: 0 }, rotation: { x: 0, y: Math.PI / 2, z: 0 } },
        pivot: [3, 0, 0],
        scale: [3, 1, 1]
      },
      {
        title: "angled child",
        parent: kStretched,
        child: { pivotOffset: { x: 0.5, y: 0, z: 0 }, rotation: { x: 0, y: Math.PI / 6, z: 0 } },
        pivot: [0, 0, 0],
        center: [-1.5 * Math.cos(Math.PI / 6), 0, 1.5 * Math.sin(Math.PI / 6)],
        scale: [3, 1, 1]
      },
      {
        title: "default child on a moved pivot",
        parent: { position: { x: 5, y: 0, z: 0 }, pivotOffset: { x: 1, y: 0, z: 0 } },
        child: {},
        pivot: [5, 0, 0],
        scale: [1, 1, 1]
      }
    ];

    for (const { title, pivot, center = pivot, scale, ...transforms } of cases) {
      const { child } = createPair(transforms.parent, transforms.child);
      const [x, y, z] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      child.mesh.matrixWorld.extractBasis(x, y, z);

      assertCloseTo(child.worldPosition, pivot, title);
      assertCloseTo(child.mesh.getWorldPosition(new THREE.Vector3()), center, title);
      assertCloseTo(child.mesh.getWorldScale(new THREE.Vector3()), scale, title);
      assertCloseTo({ x: x.dot(y), y: x.dot(z), z: y.dot(z) }, [0, 0, 0], `${title} stays a box`);
      assert.deepEqual(child.transform.scale, { x: 1, y: 1, z: 1 }, title);
    }
  });

  test("mirror flips each block from its own world pose and reports the result", () => {
    const { blocks, scene, parent, child, commands } = createPair(at(2), at(1, 3));

    const mirrored = blocks.mirror(
      [parent.uuid, child.uuid, "missing"],
      { x: true, y: false, z: false }
    );
    scene.updateMatrixWorld(true);

    assertCloseTo(parent.worldPosition, [-2, 0, 0]);
    assertCloseTo(child.worldPosition, [-3, 3, 0]);
    assert.deepEqual(mirrored, [
      { id: parent.uuid, transform: parent.transform },
      { id: child.uuid, transform: child.transform }
    ]);
    assert.deepEqual(commands, []);
  });
});
