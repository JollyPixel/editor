// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { MenuSession } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { TrackBindingsController } from "#src/features/animation/tracks/TrackBindingsController.ts";
import { createHost } from "../../fixtures/host.ts";
import {
  MENU_POINT,
  createAnimatedModel,
  runMenuItem
} from "./fixtures.ts";

function setup() {
  const model = createAnimatedModel();
  const menus: MenuSession[] = [];
  const bindings = new TrackBindingsController(createHost(), {
    openMenu: (session) => void menus.push(session)
  });
  bindings.attach(model);

  return {
    ...model,
    menus,
    bindings,
    rows: () => bindings.state?.rows.map(({ path, state, target }) => [path, state, target])
  };
}

describe("TrackBindingsController", () => {
  test("lists a track whose block was renamed, and rebinds it to a block as one undo step", async() => {
    const { document, history, ids, setScope, clipScope, menus, bindings, rows } = setup();
    assert.equal(bindings.state?.setName, "Walk");
    assert.deepEqual(rows(), [], "every track binds by name");

    document.rename(ids.arm, "Hand");
    assert.deepEqual(rows(), [["Body/Arm", "missing", null]]);

    bindings.rebind("Body/Arm", MENU_POINT);
    await runMenuItem(menus[0], "Body/Hand");
    assert.deepEqual(rows(), [["Body/Arm", "remapped", "Body/Hand"]]);
    assert.equal(history.state(setScope).undoLabel, "Rebind Body/Arm");
    assert.equal(history.state(clipScope).undoCount, 0);

    history.undo(setScope);
    assert.deepEqual(rows(), [["Body/Arm", "missing", null]]);
  });

  test("ignores a track on this model, and resets it to bind by its own path", () => {
    const { bindings, rows } = setup();

    bindings.ignore("Body/Arm");
    assert.deepEqual(rows(), [["Body/Arm", "ignored", null]]);
    bindings.reset("Body/Arm");
    assert.deepEqual(rows(), []);
  });

  test("changes nothing without the animation rights, and has no state without a linked set", () => {
    const { access, animationFocus, menus, bindings, rows } = setup();
    access.grant("hierarchy");

    bindings.ignore("Body/Arm");
    bindings.rebind("Body/Arm", MENU_POINT);
    assert.deepEqual([bindings.state?.editable, rows(), menus], [false, [], []]);

    for (const setId of ["missing", null]) {
      animationFocus.focusSet(setId);
      assert.equal(bindings.state, null, String(setId));
    }
  });
});
