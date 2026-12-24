// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { MessageParser, SchemaParser } from "@jolly-pixel/network";
import { NormalMapConfig } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import {
  blocksetCommandProtocol,
  blocksetCommandSchema,
  blocksetEditCommandSchema,
  blocksetSnapshotSchema
} from "#src/network/server.ts";
import { assertVerdicts, HEADER } from "../../helpers/commands.ts";

// CONSTANTS
const kStroke = {
  action: "stroke",
  metadata: { color: { r: 0, g: 0, b: 0, a: 255 }, positions: [{ x: 0, y: 0 }] }
};
const kNormalMap = NormalMapConfig.create().toJSON();

function blockDefined(
  fields: object
): object {
  return {
    action: "block-defined",
    block: { id: 3, name: "stone", shapeId: "cube", ...fields }
  };
}

function groupDefined(
  fields: object
): object {
  return {
    action: "material-group-defined",
    group: { id: "gold", ...fields }
  };
}

test("blocksetCommandSchema keeps every field of a defined block, off-grid tiles included", () => {
  const command = blockDefined({
    faceTextures: { top: [0.25, 2.75] },
    defaultTexture: { col: 1.3125, row: 0.5 },
    collidable: false,
    properties: { hardness: 2 }
  });

  assert.deepEqual(blocksetCommandSchema.parse(command), command);
});

describe("blocksetCommandProtocol", () => {
  test("takes pixel strokes, which are edits too, under their action", () => {
    const parsed = new MessageParser(blocksetCommandProtocol).parse({ ...HEADER, ...kStroke });

    assert.ok(parsed.ok);
    assert.equal(parsed.val.event, "stroke");
    assert.ok(blocksetEditCommandSchema.safeParse(kStroke).success);
  });

  test("takes well-formed blocks only", () => {
    assertVerdicts(blocksetCommandProtocol, [
      blockDefined({}),
      { action: "block-moved", blockId: 3, toIndex: 0 },
      { action: "block-removed", blockId: 3 }
    ], [
      blockDefined({ id: 0 }),
      blockDefined({ id: 0x10000 }),
      blockDefined({ name: undefined }),
      blockDefined({ shapeId: undefined }),
      blockDefined({ faceTextures: { top: "stone" } }),
      blockDefined({ defaultTexture: { col: 1 } }),
      blockDefined({ collidable: "no" }),
      blockDefined({ alphaMode: "glass" }),
      blockDefined({ properties: { hardness: [2] } }),
      { action: "block-moved", blockId: 3 },
      { action: "voxel-set", layerId: "Ground", metadata: {} }
    ]);
  });

  test("takes material groups within their ranges only", () => {
    assertVerdicts(blocksetCommandProtocol, [
      groupDefined({ roughness: 0.3, metalness: 1, emissive: "#FFaa00", swatch: "#FFaa00" }),
      groupDefined({ normalScale: 2.5, lightLevel: 0 }),
      groupDefined({ lightLevel: 15 }),
      { action: "material-group-renamed", groupId: "wet", to: "soaked" }
    ], [
      groupDefined({ metalness: 2 }),
      groupDefined({ swatch: "gold" }),
      groupDefined({ normalScale: -1 }),
      groupDefined({ lightLevel: 16 }),
      groupDefined({ lightLevel: 7.5 }),
      { action: "material-group-renamed", groupId: "wet", to: "" }
    ]);
  });

  test("takes blend groups, tile sizes and normal maps within their ranges only", () => {
    const zone = { regionId: "block-1", settings: "off" };
    assertVerdicts(blocksetCommandProtocol, [
      { action: "blend-group-defined", group: { id: "soil", width: 64, pattern: "bayer" } },
      { action: "blend-group-removed", groupId: "soil" },
      { action: "tile-size-updated", tileSize: 16 },
      { action: "normal-map-toggled", metadata: { config: kNormalMap } },
      { action: "normal-map-zone-set", metadata: { zone, index: 0 } }
    ], [
      { action: "blend-group-defined", group: { id: "soil", width: 65 } },
      { action: "blend-group-defined", group: { id: "soil", pattern: "stripes" } },
      { action: "tile-size-updated", tileSize: 1.5 },
      { action: "tile-size-updated", tileSize: 8192 }
    ]);
  });
});

test("blocksetSnapshotSchema requires pixels next to the document fields", () => {
  const parser = new SchemaParser(blocksetSnapshotSchema);
  const pixels = { size: { x: 8, y: 8 }, pixels: new Uint8Array() };
  const snapshot = { tileSize: 8, pixels, blocks: [], materialGroups: [{ id: "gold" }] };

  for (const [fields, verdict] of [
    [{}, true],
    [{ pixels: { ...pixels, normalMap: kNormalMap } }, true],
    [{ pixels: {} }, false],
    [{ materialGroups: [{ id: "" }] }, false]
  ] as const) {
    assert.equal(parser.parse({ ...snapshot, ...fields }).ok, verdict, JSON.stringify(fields));
  }
});
