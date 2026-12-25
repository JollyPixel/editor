// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  NormalMapConfig,
  UVRegion,
  type PixelDocumentState
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { applyPixelCommand } from "#src/network/arbiter/PixelCommandApplier.ts";
import { correctPixelCommand } from "#src/network/arbiter/PixelCorrection.ts";
import type { PixelWireCommand } from "#src/network/protocol/types.ts";
import {
  BLUE,
  command,
  freeRegion,
  gray,
  packed,
  pixelState,
  RED,
  stackedRegion
} from "../../fixtures/commands.ts";

// CONSTANTS
const kRect = { x: 4, y: 4, width: 2, height: 2 };
const kOutside = { x: 7, y: 7, width: 2, height: 2 };
const kRotated = { x: 0, y: 0, width: 2, height: 2, rotation: 1 as const };
const kZoneOff = { regionId: "r1", settings: "off" } as const;

function regionState(
  region = stackedRegion("r1")
): PixelDocumentState {
  const state = pixelState();
  state.uv.restore(region);

  return state;
}

function applied(
  state: PixelDocumentState,
  ...commands: PixelWireCommand[]
): PixelDocumentState {
  for (const each of commands) {
    applyPixelCommand(state, each);
  }

  return state;
}

describe("applyPixelCommand", () => {
  test("pixel commands paint, fill, resize and replace, packed or not", () => {
    const { buffer } = applied(
      pixelState(),
      command("stroke", { color: RED, positions: [{ x: 0, y: 0 }, { x: 1, y: 1 }] }),
      packed(command("select-edit", {
        positions: [{ x: 2, y: 0 }, { x: 3, y: 0 }],
        colors: [gray(1), gray(9)]
      })),
      command("global-fill", { fromColor: RED, toColor: BLUE })
    );
    assert.deepEqual(
      [[0, 0], [1, 1], [2, 0], [3, 0], [4, 0]].map(([x, y]) => buffer.samplePixel(x, y)),
      [[0, 0, 255, 255], [0, 0, 255, 255], [1, 1, 1, 255], [9, 9, 9, 255], [255, 255, 255, 255]]
    );

    assert.deepEqual(
      applied(pixelState(), command("resized", { size: { x: 8, y: 2 } })).buffer.size(),
      { x: 8, y: 2 }
    );
    const replaced = applied(pixelState(), command("texture-replaced", {
      size: { x: 2, y: 2 },
      pixels: new Uint8Array(16).fill(9)
    }));
    assert.deepEqual(replaced.buffer.size(), { x: 2, y: 2 });
    assert.deepEqual(replaced.buffer.samplePixel(0, 0), [9, 9, 9, 9]);
  });

  test("region commands create, move, replace and delete a region, and ignore an unknown one", () => {
    const rotated = new UVRegion(stackedRegion("r1")).rotated("ccw").toJSON();
    const cases: [PixelDocumentState, PixelWireCommand, unknown][] = [
      [pixelState(), command("uv-region-created", { region: stackedRegion("r1") }), stackedRegion("r1")],
      [regionState(), command("uv-region-deleted", { id: "r1" }), undefined],
      [
        regionState(),
        command("uv-region-moved", { id: "r1", face: null, rect: kOutside }),
        stackedRegion("r1", kOutside)
      ],
      [
        regionState(),
        command("uv-region-state-changed", { region: freeRegion("r1") }),
        freeRegion("r1")
      ],
      [
        regionState(),
        command("uv-region-rotated", { id: "r1", face: null, region: rotated }),
        rotated
      ],
      [pixelState(), command("uv-region-deleted", { id: "r1" }), undefined],
      [pixelState(), command("uv-region-moved", { id: "r1", face: null, rect: kRect }), undefined],
      [
        pixelState(),
        command("uv-region-rotated", { id: "r1", face: "top", geometry: kRotated }),
        undefined
      ]
    ];
    for (const [state, sent, expected] of cases) {
      assert.deepEqual(applied(state, sent).uv.get("r1")?.toJSON(), expected, sent.action);
    }
  });

  test("a slot command changes its slot only, and a move keeps the stored size and rotation", () => {
    const { uv } = applied(
      regionState(freeRegion("r1")),
      command("uv-region-rotated", { id: "r1", face: "top", geometry: kRotated }),
      command("uv-region-moved", {
        id: "r1",
        face: "top",
        rect: { ...kRect, width: 6, height: 1 }
      })
    );

    assert.deepEqual(uv.get("r1")?.slotGeometry("top"), { ...kRect, rotation: 1 });
    assert.deepEqual(uv.get("r1")?.slotGeometry("front"), { x: 0, y: 0, width: 2, height: 2 });
  });

  test("normal map commands toggle and patch the config, and a deleted region drops its zone", () => {
    const zoneSet = command("normal-map-zone-set", { zone: kZoneOff, index: 0 });
    const state = applied(
      regionState(),
      command("normal-map-toggled", { config: NormalMapConfig.create().toJSON() }),
      command("normal-map-defaults-patched", { patch: { strength: 6 } }),
      zoneSet
    );
    assert.equal(state.normalMap?.defaults.strength, 6);
    assert.deepEqual(state.normalMap?.zones, [kZoneOff]);

    for (const removal of [
      command("normal-map-zone-deleted", { regionId: "r1" }),
      command("uv-region-deleted", { id: "r1" })
    ]) {
      applied(state, zoneSet, removal);
      assert.deepEqual(state.normalMap?.zones, [], removal.action);
    }
    assert.equal(applied(state, command("normal-map-toggled", { config: null })).normalMap, null);
  });
});

describe("correctPixelCommand", () => {
  test("answers the pixels that lost with what the buffer holds, and nothing else", () => {
    const { buffer } = applied(
      pixelState(),
      command("stroke", { color: BLUE, positions: [{ x: 0, y: 0 }] })
    );
    const header = { clientId: "A", seq: 4, timestamp: 7 };
    const sent = command("stroke", { color: RED, positions: [{ x: 0, y: 0 }, { x: 1, y: 0 }] }, header);
    const won = command("stroke", { color: RED, positions: [{ x: 1, y: 0 }] }, header);
    const resized = command("resized", { size: { x: 1, y: 1 } });

    assert.deepEqual(correctPixelCommand(buffer, sent, won), {
      ...header,
      action: "select-edit",
      metadata: { xy: [0, 0], rgba: [0, 0, 255, 255] }
    });
    for (const nothingKept of [null, resized]) {
      assert.deepEqual(correctPixelCommand(buffer, sent, nothingKept)?.metadata, {
        xy: [0, 0, 1, 0],
        rgba: [0, 0, 255, 255, 255, 255, 255, 255]
      });
    }
    assert.equal(correctPixelCommand(buffer, resized, null), null);
  });
});
