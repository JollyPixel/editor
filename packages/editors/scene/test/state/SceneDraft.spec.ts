// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  ComponentChange,
  SceneDocument
} from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import {
  at,
  component,
  takeSnapshot
} from "../helpers/levels.ts";
import type { Probe } from "../helpers/probeComponents.ts";
import { createSceneEditing } from "../helpers/sceneEditing.ts";

function createDraft() {
  const document = new SceneDocument();
  document.addActor({
    id: "crate",
    name: "Crate",
    transform: { scale: at(2, 2, 2) },
    components: [
      component("patched", "Patched", { label: "a" }),
      component("rebuilt", "Rebuilt", { label: "a" })
    ]
  });
  document.addActor({ id: "other", name: "Other" });
  const { binding, draft } = createSceneEditing(document);
  const crate = binding.actor("crate");
  assert.ok(crate);
  let changes = 0;
  draft.subscribe("change", () => changes++);

  return {
    document,
    binding,
    draft,
    local: crate.transform.local,
    probe: binding.component("patched") as Probe,
    changes: () => changes,
    positions() {
      const stored = document.tree.actor("crate");
      assert.ok(stored);

      return [
        stored.transform.position,
        draft.transform(stored).position,
        crate.transform.local.position
      ];
    },
    labels() {
      const stored = document.tree.component("patched");
      assert.ok(stored);

      return [stored.data.label, draft.component(stored).data.label];
    }
  };
}

function relabel(
  label: string
): ComponentChange {
  return new ComponentChange({ data: { label } });
}

describe("SceneDraft", () => {
  test("keeps a transform edit while other actors change and drops it when its own actor changes", () => {
    const { document, draft, positions, changes, local } = createDraft();

    draft.transforms.edit("crate", { position: at(5) });
    document.transform("other", { position: at(1, 1, 1) });
    assert.strictEqual(changes(), 1);
    assert.deepEqual(positions(), [at(0), at(5), at(5)]);
    assert.deepEqual(local.scale, at(2, 2, 2));

    document.transform("crate", { position: at(2) });
    assert.deepEqual(positions(), [at(2), at(2), at(2)]);
  });

  test("restores the stored transform and component on discard, and forgets edits on a reset", () => {
    const { document, draft, probe, positions, labels, changes } = createDraft();

    draft.transforms.edit("crate", { position: at(5) });
    draft.components.edit("patched", relabel("b"));
    for (const _ of [1, 2]) {
      draft.transforms.discard("crate");
      draft.components.discard("patched");
    }
    assert.strictEqual(changes(), 4);
    assert.deepEqual(positions(), [at(0), at(0), at(0)]);
    assert.deepEqual([...labels(), probe.label], ["a", "a", "a"]);

    draft.transforms.edit("crate", { position: at(5) });
    draft.components.edit("patched", relabel("b"));
    document.load(takeSnapshot(document));
    assert.deepEqual(positions().slice(0, 2), [at(0), at(0)]);
    assert.deepEqual(labels(), ["a", "a"]);

    draft.transforms.edit("crate", { position: at(5) });
    draft.dispose();
    document.load(takeSnapshot(document));
    assert.deepEqual(positions()[1], at(5));
  });

  test("previews a component edit only through apply and restores the viewport on a refused commit", () => {
    const { binding, draft, probe, labels } = createDraft();
    const rebuilt = binding.component("rebuilt") as Probe;

    draft.components.edit("patched", relabel("b"));
    draft.components.edit("rebuilt", relabel("b"));
    assert.strictEqual(probe.label, "b");
    assert.strictEqual(binding.component("rebuilt"), rebuilt);
    assert.strictEqual(rebuilt.label, "a");
    assert.deepEqual(labels(), ["a", "b"]);

    draft.components.commit("patched", ComponentChange.NONE);
    assert.strictEqual(probe.label, "a");
    assert.deepEqual(labels(), ["a", "a"]);

    draft.components.edit("patched", relabel("c"));
    draft.components.commit("patched", relabel("c"));
    assert.deepEqual(labels(), ["c", "c"]);
  });
});
