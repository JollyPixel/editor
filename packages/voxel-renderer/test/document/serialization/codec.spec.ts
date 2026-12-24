// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  decodeVoxelWorld,
  encodeVoxelWorld,
  InvalidVoxelWorldError,
  parseVoxelWorld
} from "../../../src/document/serialization/index.ts";
import { MAX_BLOCK_ID } from "../../../src/document/world/index.ts";
import { makeLayerDocument, makeWorldDocument } from "../../helpers/worldDocument.ts";

// CONSTANTS
const kEmptyWorld = makeWorldDocument();
const kFullChunk = [4096, 1];

function layerWith(
  fields: object
): object {
  return { ...kEmptyWorld, layers: [{ ...makeLayerDocument(), ...fields }] };
}

function chunksWith(
  ...chunks: object[]
): object {
  return layerWith({
    chunks: chunks.map((chunk) => {
      return { at: [0, 0, 0], ...chunk };
    })
  });
}

function partnersWith(
  partners: unknown
): object {
  return chunksWith({ cells: [0], runs: [1, 1], partners });
}

function templateWith(
  fields: object
): object {
  const template = {
    id: "t1",
    name: "Steps",
    pivot: { x: 0, y: 0, z: 0 },
    chunkSize: 4,
    palette: [{ block: 1, transform: 0 }],
    chunks: [{ at: [0, 0, 0], runs: [64, 1] }],
    ...fields
  };

  return { ...kEmptyWorld, templates: [template] };
}

function rejects(
  cases: Record<string, object[]>,
  where = ""
): void {
  for (const [reason, payloads] of Object.entries(cases)) {
    for (const payload of payloads) {
      assert.throws(
        () => parseVoxelWorld(payload),
        (error) => error instanceof InvalidVoxelWorldError &&
          error.message.includes(`${where}${reason}`),
        reason
      );
    }
  }
}

describe("parseVoxelWorld", () => {
  it("keeps a well formed document", () => {
    const documents = [
      templateWith({ properties: { tag: "home" } }),
      chunksWith(
        { runs: [256, 1, 3840, 0] },
        { at: [-1, 2, 3], cells: [17, 0], runs: [2, 1], partners: { cells: [18], runs: [1, 1] } }
      )
    ];
    for (const document of documents) {
      assert.deepEqual(parseVoxelWorld(structuredClone(document)), document);
    }
  });

  it("defaults blocksets and drops unknown, retired or malformed optional fields", () => {
    const { blocksets: _blocksets, ...document } = kEmptyWorld;
    assert.deepEqual(parseVoxelWorld({
      ...document,
      objectLayers: 42,
      blocks: [],
      materialGroups: [],
      defaultTileSize: 32
    }), kEmptyWorld);
  });

  it("rejects a malformed world", () => {
    for (const payload of [null, 42]) {
      assert.throws(() => parseVoxelWorld(payload), /payload is not an object/);
    }
    rejects({
      "unsupported version 1": [{ ...kEmptyWorld, version: 1 }],
      "unsupported version 2": [{ ...kEmptyWorld, version: 2 }],
      "chunkSize is not a power of two up to 1024": [0, 1.5, 12, 2048, "16"].map((chunkSize) => {
        return { ...kEmptyWorld, chunkSize };
      }),
      "layers is not an array": [{ ...kEmptyWorld, layers: undefined }],
      "layer 0 is not an object": [{ ...kEmptyWorld, layers: [null] }],
      "templates is not an array": [{ ...kEmptyWorld, templates: {} }],
      "template 0 is not an object": [{ ...kEmptyWorld, templates: [null] }]
    });
  });

  it("rejects a malformed layer, naming it", () => {
    rejects({ "layer 0: id is not a string": [layerWith({ id: undefined })] });
    rejects({
      "name is not a string": [layerWith({ name: 1 })],
      "visible is not a boolean": [layerWith({ visible: "yes" })],
      "rank is not a layer rank": [layerWith({ rank: undefined })],
      "compositing is not": [layerWith({ compositing: "multiply" })],
      "anchor is not a boolean": [layerWith({ anchor: "yes" })],
      "position is not a coordinate": [layerWith({ position: { x: "1", y: 0, z: 0 } })],
      "properties is not an object": [layerWith({ properties: 1 })],
      "palette is not an array": [layerWith({ palette: undefined })],
      "palette entry 0 is not an object": [layerWith({ palette: [1] })],
      "palette entry 0 has no numeric block": [layerWith({ palette: [{ block: "1", transform: 0 }] })],
      "palette entry 0: block 0 is out of range": [layerWith({ palette: [{ block: 0, transform: 0 }] })],
      [`palette entry 0: block ${MAX_BLOCK_ID + 1} is out of range`]: [
        layerWith({ palette: [{ block: MAX_BLOCK_ID + 1, transform: 0 }] })
      ],
      "palette entry 0: transform 256 is out of range": [
        layerWith({ palette: [{ block: 1, transform: 256 }] })
      ],
      "chunks is not an array": [layerWith({ chunks: undefined })],
      "chunk 0 is not an object": [layerWith({ chunks: [1] })]
    }, "layer \"l1\": ");
  });

  it("rejects a malformed chunk, naming it", () => {
    rejects({
      "chunk 0: at is not a chunk coordinate": [
        [1024, 0, 0],
        [0, -513, 0],
        [0.5, 0, 0],
        [0, 0]
      ].map((at) => chunksWith({ at, runs: kFullChunk }))
    });
    rejects({
      " appears twice": [chunksWith({ runs: kFullChunk }, { runs: kFullChunk })],
      ": runs is not an array": [chunksWith({}), chunksWith({ runs: [-1, 1] })],
      ": cells is not an array": [chunksWith({ cells: "0", runs: [1, 1] })],
      ": runs has an odd length": [
        chunksWith({ runs: [4096] }),
        chunksWith({ cells: [0], runs: [1] })
      ],
      ": run 0 has length 0": [
        chunksWith({ runs: [0, 1, 4096, 0] }),
        chunksWith({ cells: [0], runs: [0, 1, 1, 1] })
      ],
      ": run 0 has value 2 past the palette": [chunksWith({ runs: [4096, 2] })],
      ": runs cover 100 cells instead of 4096": [chunksWith({ runs: [100, 1] })],
      ": runs cover more than 4096 cells": [chunksWith({ runs: [5000, 1] })],
      ": run 0 has value 0 outside the palette": [chunksWith({ cells: [0], runs: [1, 0] })],
      ": run 0 has value 2 outside the palette": [chunksWith({ cells: [0], runs: [1, 2] })],
      ": runs assign 1 cells instead of 2": [chunksWith({ cells: [0, 1], runs: [1, 1] })],
      ": cell 0 lies past 4095": [chunksWith({ cells: [4096], runs: [1, 1] })],
      ": partners is not an object": [partnersWith(1)],
      ": partners.runs is not an array": [partnersWith({})],
      ": partners.cells is not an array": [partnersWith({ cells: 1, runs: [1, 1] })],
      " partners: runs has an odd length": [partnersWith({ cells: [0], runs: [1] })],
      ": cell 1 has a partner but no voxel": [partnersWith({ cells: [1], runs: [1, 1] })]
    }, "chunk [0,0,0]");
  });

  it("rejects a malformed template, naming it", () => {
    rejects({ "template 0: id is not a string": [templateWith({ id: 1 })] });
    rejects({
      "name is not a string": [templateWith({ name: 1 })],
      "pivot is not a coordinate": [templateWith({ pivot: undefined })],
      "properties is not an object": [templateWith({ properties: 1 })],
      "chunkSize is not a power of two up to 1024": [templateWith({ chunkSize: 12 })],
      "chunk [0,0,0]: runs cover more than 64 cells": [
        templateWith({ chunks: [{ at: [0, 0, 0], runs: kFullChunk }] })
      ]
    }, "template \"t1\": ");
  });
});

describe("encodeVoxelWorld / decodeVoxelWorld", () => {
  it("round-trips a document through bytes, behind a byte order mark and whitespace", () => {
    const bytes = encodeVoxelWorld(kEmptyWorld);
    assert.ok(bytes instanceof Uint8Array);
    assert.deepEqual(decodeVoxelWorld(bytes), kEmptyWorld);
    const spaced = new TextEncoder().encode("\n \t\r");
    assert.deepEqual(
      decodeVoxelWorld(new Uint8Array([0xEF, 0xBB, 0xBF, ...spaced, ...bytes])),
      kEmptyWorld
    );
  });

  it("rejects bytes that are not a voxel document", () => {
    for (const [text, message] of [
      ["JPVW", /payload is not a known format/],
      ["{ nope", /payload is not JSON/],
      ["{}", /unsupported version/]
    ] as const) {
      assert.throws(() => decodeVoxelWorld(new TextEncoder().encode(text)), message);
    }
  });
});
