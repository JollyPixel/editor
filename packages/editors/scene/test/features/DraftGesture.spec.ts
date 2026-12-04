// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Third-party Dependencies
import {
  SceneDocument,
  type SceneChange,
  type SceneTransformPatch
} from "@jolly-pixel/asset.scene/client";
import { Systems } from "@jolly-pixel/ecs";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import { DraftGesture } from "../../src/features/viewport/DraftGesture.ts";
import { SceneDraft } from "../../src/state/SceneDraft.ts";

type DocumentEvents = {
  change: (change: SceneChange) => void;
  reset: () => void;
};

interface Stage {
  draft: SceneDraft;
  transforms: DraftGesture<SceneTransformPatch>;
  document: Emitter<DocumentEvents>;
  camera: { enabled: boolean; };
  calls: [string, ...unknown[]][];
  interrupts: number;
}

function createStage(): Stage {
  const document = Object.assign(new Emitter<DocumentEvents>(), {
    tree: new SceneDocument().tree
  });
  const camera = { enabled: true };
  const calls: [string, ...unknown[]][] = [];
  const draft = new SceneDraft({
    document: document as never,
    view: {
      previewTransform: (id, patch) => {
        calls.push(["preview", id, patch]);
      },
      previewComponent: () => undefined
    },
    writes: {
      transform: (id, patch) => calls.push(["write", id, patch]) > 0,
      changeComponent: () => true
    }
  });
  const stage: Stage = {
    draft,
    document,
    camera,
    calls,
    interrupts: 0,
    transforms: new DraftGesture({
      camera,
      document: document as never,
      channel: draft.transforms,
      onInterrupt: () => {
        stage.interrupts++;
      }
    })
  };

  return stage;
}

function moved(
  x: number
): SceneTransformPatch {
  return {
    position: {
      x,
      y: 0,
      z: 0
    }
  };
}

function remote(
  command: Record<string, unknown>,
  origin = "remote"
): SceneChange {
  return {
    origin,
    command
  } as never;
}

describe("DraftGesture", () => {
  test("previews each edit and writes the last one on end", () => {
    const stage = createStage();

    stage.transforms.begin("crate");
    assert.equal(stage.camera.enabled, false);
    stage.transforms.edit(moved(1));
    stage.transforms.edit(moved(2));
    stage.transforms.end();

    assert.deepEqual(stage.calls, [
      ["preview", "crate", moved(1)],
      ["preview", "crate", moved(2)],
      ["write", "crate", moved(2)]
    ]);
    assert.equal(stage.camera.enabled, true);
    assert.equal(stage.transforms.active, false);
  });

  test("writes nothing when a gesture ends without an edit", () => {
    const stage = createStage();

    stage.transforms.begin("crate");
    stage.transforms.end();

    assert.deepEqual(stage.calls, []);
  });

  const events = [
    {
      title: "interrupts when a peer transforms the actor",
      emit: (stage: Stage) => stage.document.emit(
        "change",
        remote({ action: "actor-transformed", id: "crate" })
      ),
      interrupts: 1
    },
    {
      title: "interrupts when the document resets",
      emit: (stage: Stage) => stage.document.emit("reset"),
      interrupts: 1
    },
    {
      title: "ignores a peer touching another actor",
      emit: (stage: Stage) => stage.document.emit(
        "change",
        remote({ action: "actor-transformed", id: "table" })
      ),
      interrupts: 0
    },
    {
      title: "ignores its own local changes",
      emit: (stage: Stage) => stage.document.emit(
        "change",
        remote({ action: "actor-transformed", id: "crate" }, "local")
      ),
      interrupts: 0
    }
  ];
  for (const { title, emit, interrupts } of events) {
    test(title, () => {
      const stage = createStage();

      stage.transforms.begin("crate");
      emit(stage);

      assert.equal(stage.interrupts, interrupts);
    });
  }

  test("interrupts when a peer overrides the dragged actor of a prefab instance", () => {
    const stage = createStage();
    const innerId = Systems.InstancePath.join("door", "frame");

    stage.transforms.begin(innerId);
    stage.document.emit("change", remote({
      action: "actor-overridden",
      id: "door",
      path: "frame"
    }));

    assert.equal(stage.interrupts, 1);
  });

  test("interrupts a component gesture only when a peer changes that component", () => {
    const stage = createStage();
    let interrupts = 0;
    const gesture = new DraftGesture({
      camera: stage.camera,
      document: stage.document as never,
      channel: stage.draft.components,
      onInterrupt: () => {
        interrupts++;
      }
    });

    gesture.begin("body");
    for (const id of ["other", "body"]) {
      stage.document.emit("change", remote({
        action: "component-changed",
        id
      }));
    }

    assert.equal(interrupts, 1);
  });
});
