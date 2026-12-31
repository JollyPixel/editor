// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { TerrainReader } from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import type {
  BrushPress,
  BrushStroke,
  BrushToolHandler
} from "#src/features/brush/model/BrushToolHandler.ts";
import { COMMIT_INTERVAL } from "#src/features/brush/model/CommitCadence.ts";
import { holeTool } from "#src/features/holes/holeTool.ts";
import { paintTool } from "#src/features/paint/paintTool.ts";
import { RampStroke } from "#src/features/sculpt/model/RampStroke.ts";
import { sculptTools } from "#src/features/sculpt/sculptTools.ts";
import { MaterialSelection } from "#src/state/MaterialSelection.ts";
import {
  SculptSettings,
  type BrushTool,
  type SculptOptions
} from "#src/state/SculptSettings.ts";
import {
  editingSetup,
  flatTile
} from "../helpers/editing.ts";

// CONSTANTS
const kPoint = { x: 32, z: 32 };
const kFrame = 0.05;

interface StrokeOptions extends Partial<SculptOptions> {
  tool?: Exclude<BrushTool, "chunks">;
  ground?: number;
}

function groundAt(
  terrain: TerrainReader
) {
  const [chunk] = terrain.chunks();

  return {
    height: terrain.sampleAt(kPoint.x, kPoint.z),
    slot: chunk.splat.dominantSlot(kPoint.x * 2, kPoint.z * 2),
    hole: chunk.holes.isHole(kPoint.x, kPoint.z)
  };
}

function strokeSetup(
  { tool = "raise", ground = 0, ...options }: StrokeOptions = {}
) {
  const editing = editingSetup([[0, 0]], (terrain) => {
    terrain.addMaterial({ name: "Ground" });
    terrain.addMaterial({ name: "Rock" });
    terrain.patch("heights", [flatTile(kPoint, ground)]);
  });
  const { document, preview, history } = editing;
  const settings = new SculptSettings();
  settings.update({ size: 4, falloff: "constant", ...options });
  const selection = new MaterialSelection(document);
  const [, rock] = document.materials.materials();
  selection.select(rock.id);
  const commits: string[] = [];
  document.subscribe("change", ({ command }) => commits.push(command.action));
  const strokeOptions = { preview, history, settings };
  const handler: BrushToolHandler = {
    ...sculptTools(strokeOptions),
    paint: paintTool({ ...strokeOptions, document, selection }),
    holes: holeTool(strokeOptions),
    ramp: { begin: (press: BrushPress) => new RampStroke(strokeOptions, press) }
  }[tool];

  return {
    ...editing,
    settings,
    selection,
    commits,
    handler,
    press: (press: Partial<BrushPress> = {}): BrushStroke => {
      const stroke = handler.begin({ point: kPoint, height: 0, lower: false, ...press });
      assert.ok(stroke);

      return stroke;
    },
    shown: () => groundAt(preview.terrain),
    confirmed: () => groundAt(document.terrain)
  };
}

function hold(
  stroke: BrushStroke,
  frames: number,
  inverted = false
): void {
  for (let frame = 0; frame < frames; frame++) {
    stroke.update(kPoint, kFrame, inverted);
  }
}

describe("brush strokes", () => {
  test("a press shows its edit at once, and confirms it as one undo step on release", () => {
    const cases = [
      ["raise", "heights-patched", "height"],
      ["paint", "splat-patched", "slot"],
      ["holes", "holes-patched", "hole"]
    ] as const;
    for (const [tool, action, field] of cases) {
      const { commits, press, shown, confirmed, undo, undoCount } = strokeSetup({ tool, paintStrength: 1 });
      const before = confirmed();
      const stroke = press();
      hold(stroke, 2);
      stroke.update({ x: kPoint.x + 3, z: kPoint.z }, kFrame, false);
      const edited = shown();
      assert.ok(edited[field] > before[field], tool);
      assert.deepEqual(confirmed(), before, tool);

      stroke.end();
      assert.deepEqual(confirmed(), edited, tool);
      assert.deepEqual(commits, [action]);
      assert.equal(undoCount(), 1, tool);

      undo();
      assert.deepEqual([confirmed(), shown()], [before, before], tool);
    }
  });

  test("a frame raises as much whether the brush moves or holds still", () => {
    const { press, shown } = strokeSetup();
    const stroke = press();
    hold(stroke, 1);
    const { height } = shown();
    stroke.update({ x: kPoint.x + 3, z: kPoint.z }, kFrame, false);

    assert.ok(Math.abs(shown().height - height * 2) < 1e-6);
  });

  test(`a long stroke confirms every ${COMMIT_INTERVAL} s, aimed or not, and undoes as one step`, () => {
    const { commits, press, shown, confirmed, undo, undoCount } = strokeSetup();
    const stroke = press();
    hold(stroke, 1);
    const stamped = shown();
    for (let frame = 0; frame < Math.ceil(COMMIT_INTERVAL / kFrame); frame++) {
      stroke.update(null, kFrame, false);
    }
    assert.ok(stamped.height > 0);
    assert.deepEqual([shown(), confirmed()], [stamped, stamped]);

    hold(stroke, 1);
    assert.ok(shown().height > confirmed().height);
    stroke.end();
    assert.equal(commits.length, 2);
    assert.equal(undoCount(), 1);
    undo();
    assert.equal(confirmed().height, 0);
  });

  test("a press refused while another stroke runs leaves the next stroke its own undo step", () => {
    const { preview, press, undoCount } = strokeSetup();
    const other = preview.beginStroke("heights");
    assert.throws(() => press());
    other.cancel();

    const stroke = press();
    hold(stroke, 2);
    stroke.end();

    assert.equal(undoCount(), 1);
  });

  test("each sculpt tool moves the ground its own way", () => {
    const cases: [direction: number, options: StrokeOptions, lower?: boolean][] = [
      [1, { tool: "raise" }],
      [-1, { tool: "raise" }, true],
      [1, { tool: "flatten", flattenTarget: "press" }],
      [-1, { tool: "flatten", flattenTarget: "fixed", flattenHeight: -5 }],
      [-1, { tool: "smooth" }],
      [-1, { tool: "terrace", terraceStep: 8 }],
      [1, { tool: "terrace", terraceStep: 4 }]
    ];
    for (const [direction, options, lower] of cases) {
      const { press, confirmed } = strokeSetup({ ground: 3, ...options });
      const stroke = press({ height: 5, lower });
      hold(stroke, 2);
      stroke.end();

      assert.equal(Math.sign(confirmed().height - 3), direction, JSON.stringify(options));
    }
  });

  test("holes are cut or filled by the mode, and the other way round while inverted", () => {
    const { settings, press, confirmed } = strokeSetup({ tool: "holes" });
    for (const [holeMode, inverted, hole] of [
      ["cut", false, true],
      ["cut", true, false],
      ["fill", true, true],
      ["fill", false, false]
    ] as const) {
      settings.update({ holeMode });
      const stroke = press();
      hold(stroke, 1, inverted);
      stroke.end();

      assert.equal(confirmed().hole, hole, `${holeMode} ${inverted}`);
    }
  });

  test("paint and holes ignore the lowering button, and paint needs a material", () => {
    for (const tool of ["paint", "holes"] as const) {
      const { handler } = strokeSetup({ tool });
      assert.equal(handler.begin({ point: kPoint, height: 0, lower: true }), null, tool);
    }

    const { document, handler } = strokeSetup({ tool: "paint" });
    for (const { id } of document.materials.materials()) {
      document.removeMaterial(id);
    }
    assert.equal(handler.begin({ point: kPoint, height: 0, lower: false }), null);
  });

  test("picking takes the material or the flatten height under the pointer", () => {
    const hit = {
      point: { x: 63.99, y: 7.126, z: 63.99 },
      normal: { x: 0, y: 1, z: 0 },
      distance: 1
    };
    const paint = strokeSetup({ tool: "paint" });
    const [ground, rock] = paint.document.materials.materials();
    paint.handler.pick?.({ ...hit, point: { ...hit.point, x: 64 } });
    assert.equal(paint.selection.selected, rock.id);
    paint.handler.pick?.(hit);
    assert.equal(paint.selection.selected, ground.id);

    const flatten = strokeSetup({ tool: "flatten" });
    flatten.handler.pick?.(hit);
    const { flattenTarget, flattenHeight } = flatten.settings.options;
    assert.deepEqual([flattenTarget, flattenHeight], ["fixed", 7.13]);
  });
});

describe("RampStroke", () => {
  test("a drag writes one ramp on release up to the height under its end, undone as one step", () => {
    const { document, press, undo, undoCount } = strokeSetup({
      tool: "ramp",
      ground: 8,
      strength: 1
    });
    function heights(): number[] {
      return [20, 32, 44].map((x) => document.terrain.sampleAt(x, 40));
    }
    const stroke = press({ point: { x: 20, z: 40 } });
    stroke.update({ x: 44, z: 40 }, kFrame, false);
    stroke.update(null, kFrame, false);
    assert.deepEqual(stroke.segment?.to, { x: 44, z: 40 });
    assert.deepEqual(heights(), [0, 8, 8]);

    stroke.end();
    stroke.update({ x: 60, z: 40 }, kFrame, false);
    stroke.end();
    assert.deepEqual(heights(), [0, 4, 8]);
    assert.equal(undoCount(), 1);
    undo();
    assert.deepEqual(heights(), [0, 8, 8]);
  });

  test("a drag that is cancelled or never moves writes nothing", () => {
    const { commits, press, undoCount } = strokeSetup({ tool: "ramp" });
    press({ height: 9 }).end();
    const stroke = press({ height: 9 });
    stroke.update({ x: 50, z: 40 }, kFrame, false);
    stroke.cancel?.();
    stroke.end();

    assert.equal(stroke.segment, null);
    assert.deepEqual([commits, undoCount()], [[], 0]);
  });
});
