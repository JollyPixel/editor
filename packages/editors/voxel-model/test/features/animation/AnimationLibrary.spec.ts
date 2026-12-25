// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ANIMATION_LIBRARY } from "#src/features/history/index.ts";
import {
  createAnimationFixture,
  createSetSource
} from "./fixtures.ts";

function createLibrary(
  source = createSetSource()
) {
  const fixture = createAnimationFixture(source);
  let changes = 0;
  fixture.animations.on("change", () => changes++);

  return {
    ...fixture,
    library: fixture.animations,
    changes: () => changes,
    links: () => [...fixture.document.tree.animationSets.values()]
  };
}

describe("AnimationLibrary", () => {
  test("opens a set when linked and releases it when unlinked", () => {
    const { source, library } = createLibrary();

    assert.equal(library.link("missing"), false);
    assert.equal(library.link("shared"), true);
    assert.deepEqual(source.opened, ["shared"]);
    assert.deepEqual(
      library.sets().map(({ id, name, users }) => [id, name, users]),
      [["shared", "Humanoid", 3]]
    );
    assert.deepEqual(library.linkable(), []);

    library.unlink("shared");
    assert.deepEqual(source.released, ["shared"]);
    assert.deepEqual(library.sets(), []);
  });

  test("without animation rights changes no link or clip", async() => {
    const { source, library, access, links } = createLibrary();
    library.link("shared");
    const clipId = source.document("shared").addClip({ name: "Idle" }) ?? "";
    access.grant("hierarchy");

    assert.equal(library.creatable, false);
    assert.equal(library.unlink("shared"), false);
    assert.equal(await library.addClip("shared", "Wave"), null);
    assert.equal(await library.copyClip({ setId: "shared", clipId }, "shared", { name: "Wave" }), null);
    await assert.rejects(library.create("Run"), /only view/);
    await assert.rejects(library.ensureOwnSet(), /only view/);
    await assert.rejects(library.share("shared", "Run"), /only view/);

    assert.deepEqual([links().map(({ id }) => id), source.document("shared").set.size], [["shared"], 1]);
  });

  test("a linked set the member may only read takes no clip, though the model allows animations", async() => {
    const { source, library, changes } = createLibrary();
    library.link("shared");
    const clipId = source.document("shared").addClip({ name: "Idle" }) ?? "";
    const before = changes();

    source.room("shared").changeRights("read");

    assert.equal(changes(), before + 1);
    assert.deepEqual([library.editable, library.editableSet("shared")], [true, false]);
    assert.equal(await library.addClip("shared", "Wave"), null);
    assert.equal(await library.copyClip({ setId: "shared", clipId }, "shared", { name: "Wave" }), null);
    assert.equal(source.document("shared").set.size, 1);
  });

  test("creates a set asset and links it", async() => {
    const { library, links } = createLibrary();

    const id = await library.create("Walk");

    assert.deepEqual(links(), [{ id, kind: "voxelanimation", bindings: [] }]);
    assert.equal(library.set(id)?.name, "Walk");
  });

  test("creates the model's own set once, then shares it under a new name", async() => {
    const { document, source, library } = createLibrary(createSetSource([]));

    const [first, second] = await Promise.all([library.ensureOwnSet(), library.ensureOwnSet()]);
    assert.deepEqual([first, source.records().length], [second, 1]);
    assert.deepEqual(document.tree.animationSets.owned, {
      id: first,
      kind: "voxelanimation",
      bindings: [],
      own: true
    });
    assert.equal(library.ownSet()?.name, "Robot");
    assert.equal(await library.ensureOwnSet(), first);

    await library.share(first, "Humanoid");
    assert.equal(library.ownSet(), undefined);
    assert.deepEqual(library.sets().map(({ name, own }) => [name, own]), [["Humanoid", false]]);
  });

  test("a first clip of the model is one library undo step, which keeps the own set linked", async() => {
    const { history, library } = createLibrary();

    const ref = await library.addClip(null, "Walk");

    assert.equal(history.state(ANIMATION_LIBRARY).undoCount, 1);
    assert.equal(history.undo(ANIMATION_LIBRARY), true);
    assert.equal(library.ownSet()?.id, ref?.setId);
    assert.equal(library.ownSet()?.document.set.size, 0);
    assert.equal(history.state(ANIMATION_LIBRARY).canUndo, false);
  });

  test("without the catalog rights creates, renames and shares no set", async() => {
    const { source, library } = createLibrary(createSetSource([]));
    const own = await library.ensureOwnSet();
    source.rights = { create: false, rename: false };

    await assert.rejects(library.create("Walk"), /cannot create/);
    await assert.rejects(library.renameSet(own, "Humanoid"), /cannot rename/);
    await assert.rejects(library.share(own, "Humanoid"), /cannot rename/);

    assert.deepEqual([library.creatable, library.renamable], [false, false]);
    assert.deepEqual(source.records().map(({ name }) => name), ["Robot"]);
    assert.equal(library.ownSet()?.id, own);
  });

  test("tells listeners when a set or the catalog changes, and stops on dispose", () => {
    const { source, library, changes } = createLibrary();
    library.link("shared");
    const linked = changes();

    source.document("shared").addClip({ name: "Idle" });
    source.notify();
    assert.equal(changes(), linked + 2);

    library.dispose();
    assert.deepEqual(source.released, ["shared"]);
    source.notify();
    source.document("shared").addClip({ name: "Walk" });
    assert.equal(changes(), linked + 2);
  });
});
