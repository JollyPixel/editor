// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Third-party Dependencies
import {
  ComponentChange,
  SceneDocument,
  type JSONValue
} from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import { SCENE_PREFERENCES } from "#src/preferences.ts";
import {
  at,
  component
} from "../helpers/levels.ts";
import { createHandles } from "../helpers/pointHandles.ts";

function route(
  id: string,
  start: JSONValue,
  end: JSONValue
) {
  return component(id, "Script", {
    properties: { start, end }
  });
}

function platformLevel(): SceneDocument {
  const level = new SceneDocument();
  level.addActor({
    id: "platform",
    name: "Platform",
    components: [route("path", [-2, 0, 0], [0, 0, 0]), route("other", [0, 2, 0], [0, 3, 0])]
  });

  return level;
}

describe("PointHandles", () => {
  test("a click picks a point and keeps its actor selected", () => {
    const { selection, click, marked } = createHandles(platformLevel());
    selection.select(["platform"]);
    assert.equal(marked().length, 4);

    click(0);

    assert.deepEqual(selection.focused, { ownerId: "platform", componentId: "path" });
    assert.deepEqual(marked(), [[-2, false], [0, true]]);

    click(-2);
    assert.deepEqual(marked(), [[-2, true], [0, false]]);

    click(-3.5);
    assert.deepEqual(selection.ids, []);
    assert.deepEqual(marked(), []);
  });

  test("drags a point with snapping, as one undo step, without moving its actor", () => {
    const { level, selection, preferences, history, access, commands, click, drag, marked } =
      createHandles(platformLevel());
    preferences.update(SCENE_PREFERENCES, { snap: true, snapMove: 1 });
    selection.select(["platform"]);
    click(0);

    drag(0.36, 2.2);

    assert.deepEqual(marked(), [[-2, false], [2, true]]);
    assert.deepEqual(level.tree.component("path")?.data, {
      properties: { start: [-2, 0, 0], end: [2, 0, 0] }
    });
    assert.deepEqual(level.tree.actor("platform")?.transform.position, at(0));
    assert.deepEqual(commands, ["component-changed"]);

    history.undo("scene");
    assert.deepEqual(marked(), [[-2, false], [0, true]]);

    access.viewOnly();
    assert.deepEqual(marked(), []);
  });

  test("starts at the first point of a component focused from elsewhere", () => {
    const { selection, click, focus, markers } = createHandles(platformLevel());
    selection.select(["platform"]);
    click(0);

    focus("other");

    assert.deepEqual(
      markers().map(({ position, selected }) => [position.y, selected]),
      [[2, true], [3, false]]
    );
  });

  test("keeps the picked named point when it is renamed or another is removed", () => {
    const level = new SceneDocument();
    function points(
      ...named: [name: string, x: number][]
    ) {
      return {
        points: named.map(([name, x]) => {
          return { name, position: at(x) };
        })
      };
    }
    level.addActor({
      id: "platform",
      name: "Platform",
      components: [component("docks", "Points", points(["Low", -2], ["Mid", 0], ["High", 2]))]
    });
    const { selection, click, drag, marked } = createHandles(level);
    selection.select(["platform"]);
    click(0);

    level.changeComponent("docks", new ComponentChange({
      data: points(["Low", -2], ["Dock", 0], ["High", 2])
    }));
    assert.deepEqual(marked(), [[-2, false], [0, true], [2, false]]);

    level.changeComponent("docks", new ComponentChange({
      data: points(["Dock", 0], ["High", 2])
    }));
    assert.deepEqual(marked(), [[0, true], [2, false]]);

    drag(0.36, 1.36);
    assert.deepEqual(level.tree.component("docks")?.data, points(["Dock", 1], ["High", 2]));
  });

  test("moves the same markers along with their actor", () => {
    const { draft, markers, marked, focus, handles } = createHandles(platformLevel());
    focus("path");
    const drawn = markers();

    draft.transforms.edit("platform", { position: at(1) });

    assert.deepEqual(marked(), [[-1, true], [1, false]]);
    assert.ok(markers().every((marker, index) => marker === drawn[index]));

    handles.actor.removeComponent(handles);
    handles.actor.world.sceneManager.endFrame();
    assert.deepEqual(markers(), []);
  });

  test("edits a point inside a prefab instance as an override", () => {
    const house = new SceneDocument();
    house.addActor({
      id: "lift",
      name: "Lift",
      transform: { position: at(1) },
      components: [route("path", [-2, 0, 0], [1, 0, 0])]
    });
    const level = new SceneDocument();
    level.addActor({
      id: "home",
      name: "Home",
      transform: { position: at(-2) },
      prefab: { id: "house", kind: "scene" }
    });
    const { selection, click, drag, marked, commands, binding } = createHandles(level, { house });
    selection.select(["home/lift"]);
    assert.deepEqual(marked(), [[-3, false], [0, false]]);

    click(0);
    drag(0.36, 1.36);

    assert.deepEqual(commands, ["component-overridden"]);
    assert.deepEqual(marked().map(([, selected]) => selected), [false, true]);
    assert.deepEqual(binding.componentEntry("home/path")?.data, {
      properties: { start: [-2, 0, 0], end: [2, 0, 0] }
    });
  });
});
