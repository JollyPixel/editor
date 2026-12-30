// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Third-party Dependencies
import {
  SceneTransform,
  type SceneCommand,
  type SceneDocument
} from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import { DraftGesture } from "#src/features/viewport/DraftGesture.ts";
import {
  at,
  houseLevel
} from "../helpers/levels.ts";
import { createSceneEditing } from "../helpers/sceneEditing.ts";

function createStage(
  channel: "transforms" | "components" = "transforms"
) {
  const { level, scenes } = houseLevel();
  level.addActor({ id: "table", name: "Table" });
  level.addComponent("table", { id: "body", type: "Patched" });
  level.addComponent("table", { id: "other", type: "Patched" });
  const editing = createSceneEditing(level, { scenes });
  const flyControls = { enabled: true };
  const stage = {
    ...editing,
    flyControls,
    interrupts: 0,
    previewed: () => editing.binding.actor("home")?.transform.local.position.x,
    gesture: new DraftGesture<object>({
      flyControls,
      document: level,
      channel: editing.draft[channel],
      onInterrupt: () => {
        stage.interrupts++;
      }
    })
  };

  return stage;
}

function transformed(
  id: string
): SceneCommand {
  return {
    action: "actor-transformed",
    id,
    transform: SceneTransform.create({ position: at(3) })
  };
}

describe("DraftGesture", () => {
  test("previews each edit, writes the last one on end, and nothing without an edit", () => {
    const { gesture, flyControls, commands, document, previewed } = createStage();

    gesture.begin("home");
    gesture.end();
    assert.deepEqual(commands, []);

    gesture.begin("home");
    assert.deepEqual([gesture.active, flyControls.enabled], [true, false]);
    for (const x of [1, 2]) {
      gesture.edit({ position: at(x) });
      assert.equal(previewed(), x);
    }
    assert.deepEqual(commands, []);

    gesture.end();
    assert.deepEqual(commands, ["actor-transformed"]);
    assert.deepEqual(document.tree.actor("home")?.transform.position, at(2));
    assert.deepEqual([gesture.active, flyControls.enabled], [false, true]);
  });

  const kChanges: [string, string, number, (level: SceneDocument) => unknown][] = [
    ["interrupts when a peer transforms the actor", "home", 1, (level) => {
      level.applyRemote(transformed("home"));
    }],
    ["interrupts when the document resets", "home", 1, (level) => {
      level.load({ environment: null, nodes: [] });
    }],
    ["interrupts when a peer overrides the dragged actor of an instance", "home/door", 1, (level) => {
      level.applyRemote({
        action: "actor-overridden",
        id: "home",
        path: "door",
        set: { transform: { position: at(1) } }
      });
    }],
    ["ignores a peer touching another actor", "home", 0, (level) => {
      level.applyRemote(transformed("table"));
    }],
    ["ignores its own local changes", "home", 0, (level) => {
      level.transform("home", { position: at(3) });
    }]
  ];
  for (const [title, id, interrupts, change] of kChanges) {
    test(title, () => {
      const stage = createStage();
      stage.gesture.begin(id);

      change(stage.document);
      assert.equal(stage.interrupts, interrupts);

      stage.gesture.dispose();
      change(stage.document);
      assert.equal(stage.interrupts, interrupts);
    });
  }

  test("interrupts a component gesture only when a peer changes that component", () => {
    const stage = createStage("components");
    stage.gesture.begin("body");

    for (const [id, interrupts] of [["other", 0], ["body", 1]] as const) {
      stage.document.applyRemote({
        action: "component-changed",
        id,
        data: { label: "b" }
      });
      assert.equal(stage.interrupts, interrupts, id);
    }
  });
});
