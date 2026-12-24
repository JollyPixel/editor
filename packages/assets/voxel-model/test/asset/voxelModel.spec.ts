// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { InvalidAssetFileError } from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import {
  BlockNet,
  createVoxelModelFile,
  VOXEL_MODEL_FILE,
  VOXEL_MODEL_FILE_VERSION
} from "#src/index.ts";
import {
  blockNode,
  folderNode,
  REFERENCE_IMAGE,
  TEXTURE,
  TRANSFORM
} from "../helpers/commands.ts";

function decodeJSON(
  value: unknown
) {
  return VOXEL_MODEL_FILE.decode(new TextEncoder().encode(JSON.stringify(value)));
}

describe("createVoxelModelFile", () => {
  test("starts with one root block named Block and its own copy of the texture reference", () => {
    const file = createVoxelModelFile({ texture: TEXTURE });
    const [block] = file.nodes;

    assert.match(block.id, /^[0-9A-Za-z]{12}$/);
    assert.deepEqual(file, {
      version: VOXEL_MODEL_FILE_VERSION,
      nodes: [blockNode(block.id, null, { name: "Block", uv: BlockNet.create() })],
      materials: [],
      animationSets: [],
      referenceImage: null,
      texture: TEXTURE
    });
    assert.notStrictEqual(file.texture, TEXTURE);
  });

  test("gives each block it is asked for its own identity", () => {
    const { nodes } = createVoxelModelFile({ texture: TEXTURE, blocks: ["Head", "Torso"] });

    assert.deepEqual(nodes.map(({ name }) => name), ["Head", "Torso"]);
    assert.notEqual(nodes[0].id, nodes[1].id);
    assert.deepEqual(createVoxelModelFile({ texture: TEXTURE, blocks: [] }).nodes, []);
  });
});

describe("VOXEL_MODEL_FILE", () => {
  test("stores only what differs from the defaults, and reads the rest back", () => {
    const position = { x: 0, y: 2, z: 0 };
    const flipAxes = { x: true, y: false, z: false };
    const shape = { type: "plane" } as const;
    const net = BlockNet.create();
    const partial = { ...net, activeFaces: ["front"] };
    const reordered = { ...net, activeFaces: net.activeFaces?.toReversed() };
    const file = {
      ...createVoxelModelFile({ texture: TEXTURE }),
      nodes: [
        folderNode("limbs"),
        blockNode("head", "limbs", { transform: { ...TRANSFORM, position }, uv: net }),
        blockNode("torso", null, { flipAxes, shape, uv: partial }),
        blockNode("tail", null, { uv: reordered })
      ]
    };
    const { activeFaces: _activeFaces, ...compactNet } = net;
    const { transform: _transform, flipAxes: _flipAxes, shape: _shape, ...bare } = blockNode("head", "limbs");

    const content = VOXEL_MODEL_FILE.encode(file);
    const stored = JSON.parse(new TextDecoder().decode(content));

    assert.deepEqual(stored.nodes, [
      folderNode("limbs"),
      { ...bare, transform: { position }, uv: compactNet },
      { ...blockNode("torso"), transform: {}, flipAxes, shape, uv: partial },
      { ...bare, id: "tail", parentId: null, name: "tail", transform: {}, uv: reordered }
    ]);
    assert.equal("referenceImage" in stored, false);
    assert.deepEqual(VOXEL_MODEL_FILE.decode(content), file);

    const illustrated = { ...file, referenceImage: REFERENCE_IMAGE };
    assert.deepEqual(VOXEL_MODEL_FILE.decode(VOXEL_MODEL_FILE.encode(illustrated)), illustrated);
  });

  test("rejects malformed documents", () => {
    const valid = {
      version: 2,
      nodes: [],
      materials: [],
      animationSets: [],
      texture: TEXTURE
    };
    assert.deepEqual(decodeJSON(valid).nodes, []);

    const { transform: _transform, uv: _uv, ...bare } = blockNode("a");
    for (const fields of [
      { version: 1 },
      { nodes: undefined },
      { materials: undefined },
      { animationSets: undefined },
      { texture: undefined },
      { texture: "tex" },
      { nodes: [bare] },
      { nodes: [{ ...blockNode("a"), transform: { size: { x: 2 } } }] }
    ]) {
      assert.throws(
        () => decodeJSON({ ...valid, ...fields }),
        InvalidAssetFileError,
        JSON.stringify(fields)
      );
    }
    assert.throws(() => decodeJSON({ ...valid, nodes: [bare] }), /\/nodes\/0/);
    assert.throws(() => VOXEL_MODEL_FILE.decode(new TextEncoder().encode("{")), InvalidAssetFileError);
  });
});
