// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Internal Dependencies
import { CellCaptures } from "../../../../src/features/blocks/library/CellCaptures.ts";
import {
  CellRepaints,
  type CellLook
} from "../../../../src/features/blocks/library/CellRepaints.ts";
import { TurntableAngles } from "../../../../src/features/blocks/library/TurntableAngles.ts";

describe("CellRepaints", () => {
  function setup() {
    const repaints = new CellRepaints<string>();

    return {
      repaints,
      due: (looks: CellLook[], meshes = ["a", "b"], last = 1) => Array.from(
        repaints.due(
          meshes.map((mesh, id) => {
            return {
              block: { id },
              mesh
            };
          }),
          {
            first: 0,
            last
          },
          (id) => looks[id]
        ),
        ({ index, mode }) => `${index} ${mode}`
      )
    };
  }

  it("paints each still cell in range once, until forgotten, invalidated or rebuilt", () => {
    const { repaints, due } = setup();
    const still: CellLook[] = ["still", "still"];
    assert.deepEqual(due(still, undefined, 0), ["0 still"]);
    assert.deepEqual(due(still, undefined, 5), ["1 still"]);
    assert.deepEqual(due(still), []);

    repaints.forget(1);
    assert.deepEqual(due(still), ["1 still"]);
    assert.deepEqual(due(still, ["rebuilt", "b"]), ["0 still"]);

    repaints.invalidate();
    assert.deepEqual(due(still), ["0 still", "1 still"]);
  });

  it("repaints a spinning cell every time, and erases hidden and removed cells once", () => {
    const { due } = setup();
    due(["still", "still"]);

    for (const looks of [["still", "spinning"], ["still", "spinning"]] as CellLook[][]) {
      assert.deepEqual(due(looks), ["1 spinning"]);
    }
    assert.deepEqual(due(["hidden", "still"]), ["0 erase", "1 still"]);
    assert.deepEqual(due(["hidden", "still"]), []);
    assert.deepEqual(due(["hidden"], ["a"]), ["1 erase"]);
    assert.deepEqual(due(["hidden"], ["a"]), []);
  });
});

describe("CellCaptures", () => {
  it("rejects a capture older than the last one landed on its cell only", () => {
    const captures = new CellCaptures();
    const older = captures.issue();
    const newer = captures.issue();

    assert.equal(captures.land(0, newer), true);
    assert.equal(captures.land(0, older), false);
    assert.equal(captures.land(1, older), true);
  });

  it("rejects the captures issued before their cell was erased or every cell reset", () => {
    const captures = new CellCaptures();
    const stale = captures.issue();
    captures.erase(0);
    assert.equal(captures.land(0, stale), false);
    assert.equal(captures.land(0, captures.issue()), true);

    const second = captures.issue();
    captures.reset();
    assert.equal(captures.land(1, second), false);
    assert.equal(captures.land(1, captures.issue()), true);
  });
});

describe("TurntableAngles", () => {
  it("spins each block from its own rest, forgetting the ones it is not told to keep", () => {
    const rest = {
      yaw: 1,
      pitch: 0.4
    };
    const angles = new TurntableAngles(rest, 0.5);
    assert.deepEqual(angles.angleForBlock(7), rest);
    assert.equal(angles.atRest(7), true);

    angles.advance(7);
    angles.advance(8);
    assert.deepEqual(angles.advance(7), { ...rest, yaw: 2 });
    assert.equal(angles.angleForBlock(7).yaw, 2);
    assert.equal(angles.atRest(7), false);

    angles.keep([8]);
    assert.deepEqual(angles.angleForBlock(7), rest);
    assert.equal(angles.angleForBlock(8).yaw, 1.5);
  });
});
