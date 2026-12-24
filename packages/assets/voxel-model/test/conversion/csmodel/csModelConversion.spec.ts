// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  PIXEL_ART_KIND,
  pixelArtAssetKind
} from "@jolly-pixel/asset.pixel-art";

// Import Internal Dependencies
import { InvalidCsModelError } from "#src/conversion/csmodel/errors/InvalidCsModelError.ts";
import {
  VOXEL_MODEL_FILE,
  voxelModelAssetKind
} from "#src/index.ts";
import {
  csModelBytes,
  type CsNodeSpec
} from "../../helpers/csModel.ts";

async function convert(
  content: Uint8Array
) {
  const conversion = voxelModelAssetKind().conversions?.[".csmodel"];
  assert.ok(conversion);
  const { content: converted, companions = [] } = await conversion(content);

  return {
    model: VOXEL_MODEL_FILE.decode(converted),
    companions
  };
}

async function convertBlocks(
  ...nodes: CsNodeSpec[]
) {
  const { model } = await convert(csModelBytes({ nodes }));

  return model.nodes.map((node) => {
    assert.ok(node.kind === "block");

    return node;
  });
}

describe("voxelModelAssetKind .csmodel conversion", () => {
  test("hangs children from the parent's box and bakes stretch into the block", async() => {
    const [body, head] = await convertBlocks(
      {
        id: 1,
        name: "Body",
        position: [1, 2, 3],
        offset: [0.5, 0, -0.25],
        stretch: [2, 1, -1],
        orientation: [Math.SQRT1_2, 0, 0, Math.SQRT1_2],
        size: [16, 8, 32]
      },
      { id: 2, parentId: 1, name: "Head", position: [0, 1, 0] }
    );

    const { rotation, ...transform } = body.transform;
    assert.deepEqual([body.id, body.parentId, body.name], ["cs-1", null, "Body"]);
    assert.deepEqual(transform, {
      position: { x: 1, y: 2, z: 3 },
      pivotOffset: { x: -1, y: 0, z: -0.25 },
      size: { x: 2, y: 0.5, z: 2 },
      scale: { x: 1, y: 1, z: 1 }
    });
    assert.deepEqual(body.flipAxes, { x: false, y: false, z: true });
    assert.ok(Math.abs(rotation.z - (Math.PI / 2)) < 1e-6);
    assert.ok(Math.abs(rotation.x) < 1e-6 && Math.abs(rotation.y) < 1e-6);

    assert.deepEqual([head.id, head.parentId, head.name], ["cs-2", "cs-1", "Head"]);
    assert.deepEqual(head.transform.position, { x: 0.5, y: 1, z: -0.25 });
    assert.deepEqual(head.flipAxes, { x: false, y: false, z: false });
  });

  test("turns a quaternion into the angles of each axis, gimbal lock included", async() => {
    const half = Math.SQRT1_2;
    const blocks = await convertBlocks(
      { id: 1, orientation: [half, half, 0, 0] },
      { id: 2, orientation: [Math.cos(0.25), 0, Math.sin(0.25), 0] },
      { id: 3, orientation: [half, 0, half, 0] },
      { id: 4, orientation: [0.5, 0.5, 0.5, 0.5] }
    );

    assert.deepEqual(
      blocks.map(({ transform: { rotation: { x, y, z } } }) => [x, y, z]
        .map((angle) => Number(angle.toFixed(3)) + 0)),
      [[1.571, 0, 0], [0, 0.5, 0], [0, 1.571, 0], [1.571, 1.571, 0]]
    );
  });

  test("mirrors then turns each face around its texture offset", async() => {
    const [{ uv }] = await convertBlocks({
      id: 1,
      size: [16, 8, 4],
      faces: [[0, 0], [24, 0], [36, 0], [44, 16], [52, 8], [-12, 20]],
      flags: [0, 1, 8, 9, 24, 4]
    });
    const [{ uv: halfTurned }] = await convertBlocks({
      id: 1,
      size: [16, 8, 4],
      faces: [[16, 8], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]],
      flags: [2, 0, 0, 0, 0, 0]
    });

    assert.equal(uv.state, "free");
    assert.deepEqual(uv.faces, {
      front: { x: 0, y: 0, width: 16, height: 8 },
      back: { x: 16, y: 0, width: 8, height: 16, rotation: 1 },
      right: { x: 32, y: 0, width: 4, height: 8, mirrored: true },
      bottom: { x: 40, y: 0, width: 4, height: 16, rotation: 1, mirrored: true },
      left: { x: 48, y: 0, width: 4, height: 8, rotation: 2 },
      top: { x: 52, y: 4, width: 4, height: 16, rotation: 3 }
    });
    assert.deepEqual(halfTurned.faces?.front, { x: 0, y: 0, width: 16, height: 8, rotation: 2 });
  });

  test("keeps a zero-size pivot block thin but with every face", async() => {
    const [pivot] = await convertBlocks({ id: 1, size: [0, 0, 0] });

    assert.deepEqual(pivot.transform.size, { x: 0.001, y: 0.001, z: 0.001 });
    assert.equal(Object.keys(pivot.uv.faces ?? {}).length, 6);
    assert.deepEqual(pivot.uv.faces?.top, { x: 0, y: 0, width: 1, height: 1 });
  });

  test("turns the texture into a pixel-art companion the model references", async() => {
    const { model, companions: [companion] } = await convert(csModelBytes({ nodes: [{ id: 1 }] }));
    const texture = pixelArtAssetKind();
    const state = texture.create("texture");
    texture.load(state, companion.content);

    assert.equal(companion.kind, PIXEL_ART_KIND);
    assert.deepEqual(model.texture, { id: companion.id, kind: PIXEL_ART_KIND });
    assert.deepEqual(state.document.buffer.size(), { x: 64, y: 32 });
  });

  test("refuses another format version, a texture that is no PNG and truncated data", async() => {
    const cases: [content: Uint8Array, message: RegExp][] = [
      [csModelBytes({ version: 4, nodes: [] }), /version 4 is not supported/],
      [csModelBytes({ nodes: [], texture: new Uint8Array(3) }), /not a PNG/],
      [csModelBytes({ nodes: [], texture: new Uint8Array(64) }), /not a PNG/],
      [csModelBytes({ nodes: [{ id: 1 }] }).subarray(0, 40), /truncated/]
    ];
    for (const [content, message] of cases) {
      await assert.rejects(convert(content), (error) => {
        assert.ok(error instanceof InvalidCsModelError);
        assert.match(error.message, message);

        return true;
      });
    }
  });
});
