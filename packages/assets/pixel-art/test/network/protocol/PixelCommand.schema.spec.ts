// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  MessageParser,
  SchemaParser
} from "@jolly-pixel/network";
import { NormalMapConfig } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import {
  isPixelCommand,
  isPixelCommandAction,
  PIXEL_COMMAND_ACTIONS,
  pixelCommandProtocol,
  pixelEditCommandSchema,
  pixelSnapshotSchema,
  uvLayoutSchema
} from "#src/network/server.ts";
import {
  gray,
  RED
} from "../../fixtures/commands.ts";

// CONSTANTS
const kParser = new MessageParser(pixelCommandProtocol);
const kHeader = { clientId: "peer", seq: 0, timestamp: 1 };
const kTile = { x: 0, y: 0, width: 16, height: 16 };
const kStroke = { color: gray(1), positions: [{ x: 0, y: 0 }] };
const kStacked = { id: "block-1", color: "#fff", state: "stacked", rect: kTile };
const kCaps = { id: "caps", name: "Caps", rows: [[["top", "bottom"], ["front", "back"]]] };
const kSettings = NormalMapConfig.create().toJSON().defaults;
const kTriangle = { shape: "triangle", corner: "top-left", rect: kTile };
const kHalf = { x: 0, y: 0, width: 0.5, height: 1 };

function created(
  faces: unknown,
  extra: object = {}
): [string, unknown] {
  return [
    "uv-region-created",
    { region: { id: "block-1", color: "#fff", state: "free", faces, ...extra } }
  ];
}

function compound(
  ...parts: unknown[]
): object {
  return {
    shape: "compound",
    rect: kTile,
    parts
  };
}

function accepts(
  action: string,
  metadata: unknown
): boolean {
  return kParser.parse({
    ...kHeader,
    action,
    metadata
  }).ok;
}

describe("pixelCommandProtocol", () => {
  const accepted: [action: string, metadata: unknown][] = [
    ["stroke", kStroke],
    ["stroke", { color: gray(1), xy: [0, 0] }],
    ["select-edit", { positions: kStroke.positions, colors: [gray(1)] }],
    ["select-edit", { xy: [0, 0], rgba: [1, 1, 1, 255] }],
    ["global-fill", { fromColor: gray(1), toColor: gray(2) }],
    ["resized", { size: { x: 1, y: 4 } }],
    ["texture-replaced", { size: { x: 1, y: 1 }, pixels: new Uint8Array(4) }],
    ["uv-region-created", { region: { ...kStacked, name: "Block" } }],
    created({ right: kTile, "top.1": kTile }, { activeFaces: ["right", "top.1"] }),
    created({ right: compound(kHalf, { ...kTriangle, rect: { ...kHalf, x: 0.5 } }) }),
    ["uv-region-deleted", { id: "block-1" }],
    ["uv-region-moved", { id: "block-1", face: "top.1", rect: kTile }],
    ["uv-region-moved", { id: "block-1", face: null, rect: kTile }],
    ["uv-region-state-changed", { region: kStacked }],
    ["uv-region-rotated", { id: "block-1", face: "top", geometry: { ...kTile, rotation: 1 } }],
    ["uv-region-rotated", { id: "block-1", face: "left", geometry: { ...kTriangle, rotation: 3 } }],
    [
      "uv-region-rotated",
      { id: "block-1", face: null, region: { ...kStacked, rect: { ...kTile, rotation: 2 } } }
    ],
    ["uv-region-mirrored", { id: "block-1", face: "top", geometry: { ...kTile, mirrored: true } }],
    ["uv-net-saved", { net: kCaps }],
    ["uv-net-saved", { net: { ...kCaps, rows: [[null, ["top"]]] } }],
    ["uv-net-deleted", { id: "caps" }],
    ["uv-net-default-changed", { id: null }],
    ["palette-color-changed", { index: 255, color: RED }],
    ["palette-replaced", { colors: Array.from({ length: 256 }, () => RED) }],
    ["normal-map-toggled", { config: { defaults: kSettings, zones: [] } }],
    ["normal-map-toggled", { config: null }],
    ["normal-map-defaults-patched", { patch: { strength: 4, levels: 3 } }],
    ["normal-map-zone-set", { zone: { regionId: "a", settings: { invert: true } }, index: 0 }],
    ["normal-map-zone-set", { zone: { regionId: "a", settings: "off" }, index: 0 }],
    ["normal-map-zone-deleted", { regionId: "a" }]
  ];
  const rejected: [action: string, metadata: unknown][] = [
    ["unknown", kStroke],
    ["stroke", { ...kStroke, positions: [{ x: 0.5, y: 0 }] }],
    ["stroke", { color: gray(1), xy: [0.5, 0] }],
    ["resized", { size: { x: 0, y: 4 } }],
    ["texture-replaced", { size: { x: 1, y: 1 }, pixels: "AAAA" }],
    ["uv-region-created", { region: { state: "stacked", rect: kTile } }],
    ["uv-region-created", { region: { ...kStacked, id: "" } }],
    created({}),
    created({ top: { ...kTile, width: 0 } }),
    created({ top: { ...kTile, rotation: 0.5 } }),
    created({ top: kTile }, { activeFaces: [] }),
    created({ top: { ...kTriangle, corner: "top" } }),
    created({ right: compound() }),
    created({ right: compound({ ...kHalf, width: 1.5 }) }),
    created({ right: compound({ ...kHalf, x: -0.5 }) }),
    ["uv-region-moved", { id: "block-1", face: "", rect: kTile }],
    ["uv-region-rotated", { id: "block-1", face: "top", geometry: { ...kTile, rotation: 4 } }],
    ["uv-region-rotated", { id: "block-1", face: null, geometry: kTile }],
    ["uv-net-saved", { net: { ...kCaps, id: "" } }],
    ["uv-net-saved", { net: { ...kCaps, rows: [["top"]] } }],
    ["uv-net-saved", { net: { ...kCaps, rows: [[[""]]] } }],
    ["uv-net-deleted", { id: "" }],
    ...[-1, 256, 0.5].flatMap((value): [string, unknown][] => [
      ["palette-color-changed", { index: value, color: RED }],
      ["palette-color-changed", { index: 0, color: { ...RED, a: value } }]
    ]),
    ["palette-color-changed", { index: 0, color: { ...RED, extra: 1 } }],
    ["palette-replaced", { colors: [] }],
    ["palette-replaced", { colors: Array.from({ length: 257 }, () => RED) }],
    ["normal-map-defaults-patched", { patch: { levels: 4 } }],
    ["normal-map-defaults-patched", { patch: { levels: 1 } }],
    ["normal-map-defaults-patched", { patch: { strength: -1 } }],
    ["normal-map-defaults-patched", { patch: { bevel: { ...kSettings.bevel, width: 0 } } }],
    ["normal-map-zone-set", { zone: { regionId: "", settings: "off" }, index: 0 }],
    ["normal-map-zone-set", { zone: { regionId: "a", settings: "off" } }],
    ["normal-map-zone-set", { zone: { regionId: "a", settings: "off" }, index: -1 }],
    ["normal-map-zone-deleted", { regionId: "" }]
  ];

  test("accepts every action, in each of its forms", () => {
    for (const [action, metadata] of accepted) {
      assert.equal(accepts(action, metadata), true, `${action} ${JSON.stringify(metadata)}`);
    }
    assert.deepEqual(new Set(accepted.map(([action]) => action)), new Set(PIXEL_COMMAND_ACTIONS));
  });

  test("rejects invalid metadata", () => {
    for (const [action, metadata] of rejected) {
      assert.equal(accepts(action, metadata), false, `${action} ${JSON.stringify(metadata)}`);
    }
  });

  test("rejects an invalid header and names the event of a valid command", () => {
    const stroke = { ...kHeader, action: "stroke", metadata: kStroke };
    for (const header of [{ timestamp: Number.NaN }, { seq: -1 }, { clientId: 42 }]) {
      assert.equal(kParser.parse({ ...stroke, ...header }).ok, false, JSON.stringify(header));
    }
    const parsed = kParser.parse(stroke);
    assert.ok(parsed.ok);
    assert.equal(parsed.val.event, "stroke");
  });

  test("PIXEL_COMMAND_ACTIONS names exactly the actions of the protocol", () => {
    assert.deepEqual([...PIXEL_COMMAND_ACTIONS].toSorted(), pixelCommandProtocol.events.toSorted());
    const names = { stroke: true, "block-defined": false, toString: false };
    for (const [action, known] of Object.entries(names)) {
      assert.equal(isPixelCommandAction(action), known, action);
      assert.equal(isPixelCommand({ action }), known, action);
    }
  });

  test("pixelEditCommandSchema takes document commands only: no packed stroke, no binary", () => {
    const wireOnly = accepted.filter(([action, metadata]) => action === "texture-replaced" ||
      Object.hasOwn(metadata as object, "xy"));
    assert.equal(wireOnly.length, 3);
    for (const entry of accepted) {
      const [action, metadata] = entry;
      assert.equal(
        pixelEditCommandSchema.safeParse({ action, metadata }).success,
        !wireOnly.includes(entry),
        `${action} ${JSON.stringify(metadata)}`
      );
    }
  });
});

test("uvLayoutSchema accepts each region state without identity, and requires its geometry", () => {
  const cases: [layout: unknown, valid: boolean][] = [
    [{ state: "stacked", rect: kTile }, true],
    [{ state: "unfolded", faces: { front: kTile }, activeFaces: ["front"] }, true],
    [{ state: "free", faces: { top: kTile } }, true],
    [{ state: "folded", rect: kTile }, false],
    [{ state: "unfolded" }, false],
    [{ state: "stacked" }, false]
  ];
  for (const [layout, valid] of cases) {
    assert.equal(new SchemaParser(uvLayoutSchema).parse(layout).ok, valid, JSON.stringify(layout));
  }
});

test("pixelSnapshotSchema takes raw or PNG bytes, not base64, and valid optional fields", () => {
  const data = new Uint8Array(4);
  const cases: [patch: object, valid: boolean][] = [
    [{}, true],
    [{ pixels: { format: "png", data } }, true],
    [{ pixels: "AAAA" }, false],
    [{ pixels: { format: "png", data: "AAAA" } }, false],
    [{ pixels: { format: "webp", data } }, false],
    [{ size: { x: 0, y: 1 } }, false],
    [{ uvRegions: [kStacked] }, true],
    [{ uvRegions: [{ id: "", color: "#fff", state: "free" }] }, false],
    [{ palette: [RED] }, true],
    [{ palette: [] }, false],
    [{ uvNets: { nets: [kCaps] } }, true],
    [{ uvNets: { nets: [{ id: "caps" }] } }, false],
    [{ normalMap: { defaults: kSettings, zones: [] } }, true],
    [{ normalMap: { defaults: {}, zones: [] } }, false]
  ];
  for (const [patch, valid] of cases) {
    const snapshot = { size: { x: 1, y: 1 }, pixels: data, ...patch };
    assert.equal(new SchemaParser(pixelSnapshotSchema).parse(snapshot).ok, valid, JSON.stringify(patch));
  }
});
