// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Third-party Dependencies
import * as THREE from "three";
import { SceneDocument } from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import { pivotPoint } from "#src/features/viewport/actorHit.ts";
import { ViewportClick } from "#src/features/viewport/ViewportClick.ts";
import type { ActorAnchor } from "#src/state/AnchorPicks.ts";
import {
  assertClose,
  at,
  SPAWN
} from "../helpers/levels.ts";
import { createSceneEditing } from "../helpers/sceneEditing.ts";
import { cameraAt } from "../helpers/viewportCamera.ts";

function clickedScene() {
  const level = new SceneDocument();
  level.addActor({ id: "wall", name: "Wall", transform: { position: at(0, 5) } });
  level.addActor({ id: "crate", name: "Crate" });
  const editing = createSceneEditing(level);
  editing.addBox("wall").layers.set(3);
  editing.addBox("crate");
  const held = new Set<string>();
  const mouse = { x: 0, wasDown: false };
  Object.assign(editing.world, {
    input: {
      mouse: {
        wasJustPressed: () => held.has("left") && !mouse.wasDown,
        wasJustReleased: () => !held.has("left") && mouse.wasDown,
        isDown: () => held.has("left"),
        positionTo: (target: THREE.Vector2) => target.set(mouse.x, 0),
        viewportPositionTo: (target: THREE.Vector2) => target.set(0, 0)
      },
      keyboard: {
        isDown: (key: string) => held.has(key),
        wasJustPressed: (key: string) => held.has(key)
      }
    }
  });
  const calls: unknown[] = [];
  const mover = {
    dragging: false,
    begin(
      _aimed: THREE.Raycaster,
      plane: string
    ): boolean {
      calls.push(["begin", plane]);
      mover.dragging = true;

      return true;
    },
    move: (_aimed: THREE.Raycaster, modifiers: object) => calls.push(["move", modifiers]),
    end: () => calls.push("end"),
    cancel: () => calls.push("cancel")
  };
  const tool = { busy: false };
  const points = { picked: false };
  const anchors: { picked: ActorAnchor | null; } = { picked: null };
  editing.anchorPicks.on("pick", (anchor) => calls.push(anchor));
  const click = new ViewportClick(editing.world.createActor("viewport-click"), {
    ...editing,
    flyControls: {
      camera: { threeCamera: cameraAt(at(0, 10)) },
      enterOrbitFocus: (point) => calls.push(["orbit", Math.round(point?.y ?? 0)])
    },
    targets: editing.live,
    locks: level.tree,
    points: { pick: () => points.picked },
    anchors: { pick: () => anchors.picked },
    mover,
    tools: [tool]
  });
  function frame(
    ...down: string[]
  ): void {
    mouse.wasDown = held.has("left");
    held.clear();
    for (const key of down) {
      held.add(key);
    }
    click.update();
  }

  return {
    ...editing,
    calls,
    mover,
    tool,
    points,
    anchors,
    mouse,
    frame,
    click(
      ...keys: string[]
    ): void {
      frame("left", ...keys);
      frame(...keys);
    }
  };
}

describe("ViewportClick", () => {
  test("selects the first unlocked actor under the pointer, on any layer", () => {
    const { document, selection, click } = clickedScene();

    for (const [locked, selected] of [
      [null, ["wall"]],
      ["wall", ["crate"]],
      ["crate", []]
    ] as const) {
      if (locked !== null) {
        document.lock(locked, true);
      }
      click();
      assert.deepEqual(selection.ids, selected, `${locked} locked`);
    }
  });

  test("toggles with Ctrl, orbits with Alt, picks points and anchors first and ignores busy tools", () => {
    const { selection, calls, tool, points, anchors, click } = clickedScene();
    selection.select(["crate"]);

    click("ControlLeft");
    assert.deepEqual(selection.ids, ["wall", "crate"]);

    click("AltLeft");
    assert.deepEqual(calls.splice(0), [["orbit", 6]]);

    anchors.picked = { ownerId: "crate", anchor: SPAWN };
    points.picked = true;
    click();
    assert.deepEqual([selection.ids, calls], [["wall", "crate"], []]);

    points.picked = false;
    click();
    assert.deepEqual(calls.splice(0), [anchors.picked]);

    anchors.picked = null;
    tool.busy = true;
    click();
    assert.deepEqual([selection.ids, calls], [["wall", "crate"], []]);
  });

  test("drags the actor once the pressed pointer travels, lifting it with Ctrl, until released", () => {
    for (const [key, plane, last, end] of [
      ["ShiftLeft", "ground", [], "end"],
      ["ControlLeft", "vertical", ["left", "Escape"], "cancel"]
    ] as const) {
      const { selection, calls, mouse, frame } = clickedScene();

      frame("left");
      mouse.x = 5;
      frame("left", key);
      frame(...last);

      assert.deepEqual(calls, [
        ["begin", plane],
        ["move", { rest: key === "ShiftLeft", free: false }],
        end
      ]);
      assert.deepEqual(selection.ids, []);
    }
  });
});

describe("pivotPoint", () => {
  for (const [title, origin, pitch, visible, expected] of [
    ["the surface of the first actor under the pointer", at(0, 10), -Math.PI / 2, true, at(0, 1)],
    ["the ground behind a hidden actor", at(0, 10), -Math.PI / 2, false, at(0)],
    ["a point ahead when nothing is within reach", at(0, 0.5, 150), 0, true, at(0, 0.5, 140)]
  ] as const) {
    test(`pivots on ${title}`, () => {
      const { document, live, scene, addBox } = createSceneEditing();
      document.addActor({ id: "crate", name: "Crate", visible });
      addBox("crate");
      const overlay = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2));
      overlay.position.y = 5;
      scene.add(overlay);
      scene.updateMatrixWorld(true);
      const aimed = new THREE.Raycaster();
      aimed.setFromCamera(new THREE.Vector2(), cameraAt(origin, pitch));

      assertClose(pivotPoint(aimed, scene, live), expected);
    });
  }
});
