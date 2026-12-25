// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { Dialog } from "@jolly-pixel/ui/elements/dialog";
import type { Tree } from "@jolly-pixel/ui/elements/tree";
import type { Button } from "@jolly-pixel/ui/elements/button";

// Import Internal Dependencies
import type { AssetPickOptions } from "#src/session/picker/pickAsset.ts";
import { openSession } from "../helpers/session/connection.ts";
import { fire } from "../helpers/ui/elements.ts";

// CONSTANTS
const kPick: AssetPickOptions = {
  kinds: [
    {
      kind: "pixelart",
      label: "Pixel art",
      extension: ".pixelart"
    }
  ],
  title: "Pick a texture"
};
const kGrass = {
  id: "grass",
  kind: "pixelart"
};

async function openPicker(
  t: TestContext,
  options: Partial<AssetPickOptions> = {}
) {
  const { session } = await openSession(t);
  const picked = session.pickAsset({
    ...kPick,
    ...options
  });
  const dialog = await t.waitFor(() => {
    const element = document.querySelector<Dialog>("jolly-dialog");
    assert.ok(element?.open);

    return element;
  });
  const tree = dialog.querySelector<Tree>("jolly-tree");
  const search = dialog.querySelector("jolly-search");
  assert.ok(tree && search);
  const [cancel, pick] = dialog.querySelectorAll<Button>("jolly-button");

  return {
    session,
    picked,
    tree,
    search,
    cancel,
    pick
  };
}

describe("EditorSession.pickAsset", () => {
  test("keeps Pick disabled until an asset is selected, then resolves it", async(t) => {
    const { picked, tree, search, pick } = await openPicker(t);
    assert.deepEqual(tree.nodes.map((node) => node.label), ["grass", "stone"]);
    assert.equal(pick.disabled, true);

    fire(search, "jolly-input", { value: "gra" });
    assert.equal(tree.filter, "gra");
    fire(tree, "jolly-select", { selected: ["asset:grass"] });
    assert.equal(pick.disabled, false);
    pick.click();

    assert.deepEqual(await picked, kGrass);
  });

  test("picks an asset row on activation", async(t) => {
    const { picked, tree } = await openPicker(t);

    fire(tree, "jolly-activate", { id: "asset:grass" });

    assert.deepEqual(await picked, kGrass);
  });

  test("resolves null on Cancel or once the session closes, even with a current asset", async(t) => {
    for (const closed of [false, true]) {
      const { session, picked, cancel, pick } = await openPicker(t, { current: kGrass });
      assert.equal(pick.disabled, false);

      if (closed) {
        session.dispose();
      }
      else {
        cancel.click();
      }

      assert.equal(await picked, null);
    }
  });

  test("rejects on a disposed session", async(t) => {
    const { session } = await openSession(t);
    session.dispose();

    await assert.rejects(session.pickAsset(kPick), /disposed/);
    assert.equal(document.querySelector("jolly-dialog"), null);
  });
});
