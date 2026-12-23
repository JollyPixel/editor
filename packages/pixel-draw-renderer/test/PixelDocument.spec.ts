// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { PixelCommand } from "#src/sync/PixelCommand.ts";
import type { PixelTransparency } from "#src/PixelDocument.ts";
import type { UVGeometry } from "#src/uv/geometry/types.ts";
import {
  BLUE,
  RED,
  rgba,
  TRANSPARENT,
  WHITE
} from "./helpers/colors.ts";
import {
  createDocument,
  pixelAt,
  stackedRegion
} from "./helpers/document/document.ts";

describe("PixelDocument local edits", () => {
  test("painting records one step and emits one command, undo and redo replay it", () => {
    const events: PixelCommand[] = [];
    const doc = createDocument(events);
    let drawEnds = 0;
    doc.on("draw-end", () => drawEnds++);
    const before = pixelAt(doc, 1, 1);

    doc.paintPixels([{ x: 1, y: 1 }], RED);
    assert.deepEqual(pixelAt(doc, 1, 1), rgba(RED));
    assert.equal(doc.canUndo, true);
    assert.equal(drawEnds, 1);

    assert.equal(doc.undo(), true);
    assert.deepEqual(pixelAt(doc, 1, 1), before);
    assert.equal(doc.redo(), true);
    assert.deepEqual(pixelAt(doc, 1, 1), rgba(RED));
    assert.deepEqual(events.map(({ action }) => action), ["stroke", "stroke", "stroke"]);
  });

  test("painting no pixels records nothing", () => {
    const events: PixelCommand[] = [];
    const doc = createDocument(events);
    doc.on("draw-end", () => assert.fail("draw-end"));

    doc.paintPixels([], RED);
    doc.paint([], () => RED);
    doc.recordStroke([], [], []);

    assert.deepEqual(events, []);
    assert.equal(doc.canUndo, false);
  });

  test("undo of a stroke restores each pixel's own color", () => {
    const doc = createDocument();
    doc.paintPixels([{ x: 0, y: 0 }], RED);
    doc.paintPixels([{ x: 1, y: 0 }], BLUE);
    doc.paintPixels([{ x: 0, y: 0 }, { x: 1, y: 0 }], { ...RED, g: 9 });
    doc.undo();

    assert.deepEqual(pixelAt(doc, 0, 0), rgba(RED));
    assert.deepEqual(pixelAt(doc, 1, 0), rgba(BLUE));
  });

  test("a painted selection edit applies its colors and undoes them", () => {
    const doc = createDocument();
    doc.paintSelectionEdit({
      positions: [{ x: 1, y: 0 }],
      beforeColors: [WHITE],
      afterColors: [RED],
      before: null,
      after: null
    });
    assert.deepEqual(pixelAt(doc, 1, 0), rgba(RED));

    assert.equal(doc.undo(), true);
    assert.deepEqual(pixelAt(doc, 1, 0), rgba(WHITE));
  });

  test("a local edit emits its change, then its command carrying that change", () => {
    const doc = createDocument();
    const order: string[] = [];
    doc.on("change", (change) => order.push(`change:${change.command.action}`));
    doc.on("command", (command, change) => order.push(`command:${command.action}:${change.command.action}`));

    doc.paintGlobalFill({
      positions: [{ x: 0, y: 0 }],
      fromColor: TRANSPARENT,
      toColor: RED
    });

    assert.deepEqual(order, ["change:stroke", "command:global-fill:stroke"]);
  });

  test("undo and redo of a resize restore the exact pixels", () => {
    const events: PixelCommand[] = [];
    const doc = createDocument(events);
    doc.paintPixels([{ x: 3, y: 3 }], RED);
    doc.resize({ x: 2, y: 2 });
    doc.paintPixels([{ x: 0, y: 0 }], BLUE);
    doc.resize({ x: 4, y: 4 });
    const grown = doc.buffer.pixels();

    doc.undo();
    doc.undo();
    events.length = 0;
    doc.undo();
    assert.deepEqual(doc.size(), { x: 4, y: 4 });
    assert.deepEqual(pixelAt(doc, 3, 3), rgba(RED));
    assert.deepEqual(events.map(({ action }) => action), ["texture-replaced"]);

    doc.redo();
    doc.redo();
    doc.redo();
    assert.deepEqual(doc.buffer.pixels(), grown);
    const last = events.at(-1);
    assert.ok(last?.action === "texture-replaced");
    assert.deepEqual(new Uint8ClampedArray(last.metadata.pixels), grown);
  });
});

describe("PixelDocument UV edits", () => {
  test("creation, move and resize undo and redo as local commands", () => {
    const events: PixelCommand[] = [];
    const doc = createDocument(events);
    const region = doc.uv.create({ width: 2, height: 2 });
    const moved = { x: 1, y: 1, width: 2, height: 2 };
    doc.uv.move(region.id, moved);
    events.length = 0;
    const origins = new Set<string>();
    doc.on("change", (change) => origins.add(change.origin));

    doc.undo();
    doc.redo();
    assert.deepEqual(events.splice(0), [region.bounds, moved].map((rect) => {
      return {
        action: "uv-region-moved",
        metadata: { id: region.id, face: null, rect }
      };
    }));

    doc.uv.resize(region.id, { ...moved, width: 3 });
    doc.undo();
    assert.deepEqual(doc.uv.get(region.id)?.bounds, moved);
    doc.redo();
    assert.equal(doc.uv.get(region.id)?.bounds.width, 3);
    assert.deepEqual(
      events.splice(0).map(({ action }) => action),
      ["uv-region-state-changed", "uv-region-state-changed", "uv-region-state-changed"]
    );

    doc.undo();
    doc.undo();
    doc.undo();
    assert.deepEqual(events.at(-1), {
      action: "uv-region-deleted",
      metadata: { id: region.id }
    });
    assert.deepEqual([...origins], ["local"]);
  });

  test("a step on a region that is gone applies nothing", () => {
    const doc = createDocument();
    const region = doc.uv.create({ width: 2, height: 2 });
    doc.applyRemoteCommand({ action: "uv-region-deleted", metadata: { id: region.id } });

    assert.equal(doc.applyStep({
      action: "uv-region-moved",
      metadata: { id: region.id, face: null, rect: region.bounds }
    }), null);
    assert.equal(doc.uv.get(region.id), undefined);
  });
});

describe("PixelDocument disownUvRegions", () => {
  function isExternal(
    id: string
  ): boolean {
    return id.startsWith("ext:");
  }

  test("owns every region by default and takes them back once every filter is released", () => {
    const doc = createDocument();
    assert.equal(doc.ownsUvRegion("ext:a"), true);

    const releaseExternal = doc.disownUvRegions(isExternal);
    const releaseA = doc.disownUvRegions((id) => id === "ext:a");
    releaseExternal();
    assert.equal(doc.ownsUvRegion("ext:a"), false);
    assert.equal(doc.ownsUvRegion("ext:b"), true);

    releaseA();
    assert.equal(doc.ownsUvRegion("ext:a"), true);
  });

  test("edits an external region without commands or history, still recording owned ones", () => {
    const events: PixelCommand[] = [];
    const doc = createDocument(events);
    doc.disownUvRegions(isExternal);

    const { id } = doc.uv.create({ id: "ext:a", width: 4, height: 4, state: "stacked" });
    doc.uv.move(id, { x: 2, y: 2, width: 4, height: 4 });
    assert.equal(doc.uv.rotate(id, "cw"), true);
    assert.equal(doc.uv.applyState(id, "unfolded"), true);
    doc.uv.delete(id);
    assert.equal(doc.canUndo, false);

    doc.uv.create({ id: "own", width: 4, height: 4 });
    doc.paintPixels([{ x: 0, y: 0 }], RED);
    assert.deepEqual(events.map(({ action }) => action), ["uv-region-created", "stroke"]);
  });

  test("ignores remote commands and snapshot regions for external regions", () => {
    const doc = createDocument();
    doc.disownUvRegions(isExternal);
    const kept = doc.uv.create({ id: "ext:kept", width: 4, height: 4 });
    const before = kept.toJSON();

    const commands: PixelCommand[] = [
      { action: "uv-region-created", metadata: { region: stackedRegion("ext:remote") } },
      { action: "uv-region-state-changed", metadata: { region: stackedRegion(kept.id) } },
      { action: "uv-region-moved", metadata: { id: kept.id, face: null, rect: { ...kept.bounds, x: 1 } } },
      { action: "uv-region-deleted", metadata: { id: kept.id } }
    ];
    for (const command of commands) {
      doc.applyRemoteCommand(command);
    }
    doc.loadSnapshot({
      size: { x: 1, y: 1 },
      pixels: new Uint8ClampedArray([1, 2, 3, 255]),
      uvRegions: [stackedRegion("ext:stored"), stackedRegion("own")]
    });

    assert.deepEqual([...doc.uv.regions].map((region) => region.id).sort(), [kept.id, "own"]);
    assert.deepEqual(doc.uv.get(kept.id)?.toJSON(), before);
    assert.deepEqual(pixelAt(doc, 0, 0), [1, 2, 3, 255]);
  });
});

test("PixelDocument.loadSnapshot replaces pixels and UV regions silently and emits a load reset", () => {
  const events: PixelCommand[] = [];
  const doc = createDocument(events);
  doc.uv.create({ width: 2, height: 2 });
  events.length = 0;
  const resets: string[] = [];
  doc.on("reset", (cause) => resets.push(cause));

  const region = stackedRegion("a", 1);
  doc.loadSnapshot({
    size: { x: 2, y: 1 },
    pixels: new Uint8ClampedArray([1, 2, 3, 255, 4, 5, 6, 255]),
    uvRegions: [region]
  });

  assert.deepEqual(doc.size(), { x: 2, y: 1 });
  assert.deepEqual(pixelAt(doc, 1, 0), [4, 5, 6, 255]);
  assert.deepEqual([...doc.uv.regions].map((stored) => stored.toJSON()), [region]);
  assert.deepEqual(events, []);
  assert.deepEqual(resets, ["load"]);
});

test("PixelDocument.transparency tells cutout from translucent pixels", () => {
  const doc = createDocument();
  doc.loadSnapshot({
    size: { x: 2, y: 2 },
    pixels: new Uint8ClampedArray([
      0, 0, 0, 0,
      90, 180, 255, 120,
      1, 2, 3, 255,
      4, 5, 6, 255
    ])
  });
  const cases: [string, UVGeometry, PixelTransparency][] = [
    ["opaque pixels", { x: 0, y: 1, width: 2, height: 1 }, "opaque"],
    ["an empty rect", { x: 0, y: 0, width: 0, height: 0 }, "opaque"],
    ["a transparent pixel", { x: 0, y: 0, width: 1, height: 1 }, "cutout"],
    ["a translucent pixel", { x: 1, y: 0, width: 1, height: 1 }, "translucent"],
    ["translucent after transparent", { x: 0, y: 0, width: 2, height: 1 }, "translucent"],
    ["opaque pixels past the texture", { x: 0, y: 1, width: 4, height: 4 }, "cutout"]
  ];

  for (const [name, geometry, expected] of cases) {
    assert.equal(doc.transparency(geometry), expected, name);
    assert.equal(doc.hasTransparency(geometry), expected !== "opaque", name);
  }
});
