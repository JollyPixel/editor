// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  createStarterSceneFile,
  isSceneActor,
  SCENE_FILE
} from "#src/index.ts";
import {
  actor,
  at,
  DUSK,
  folder,
  ids,
  sceneFile
} from "../helpers/scene.ts";

function encodeJSON(
  value: unknown
): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(value));
}

test("createStarterSceneFile seeds a camera aimed at the origin, a sun and a sky", () => {
  const actors = createStarterSceneFile().nodes.filter(isSceneActor);

  assert.deepEqual(
    actors.map(({ name, components }) => [name, components.map(({ type, data }) => [type, data])]),
    [
      ["Main Camera", [["Camera", { projectionMode: "perspective" }]]],
      ["Sun", [["Light", { kind: "directional", castShadow: true }]]],
      ["Sky", [["Light", { kind: "hemisphere" }]]]
    ]
  );
  assert.equal(new Set(actors.flatMap((entry) => ids([entry, ...entry.components]))).size, 6);

  const { position, rotation } = actors[0].transform;
  assert.deepEqual(position, { x: 0, y: 2, z: 6 });
  assert.ok(Math.abs(Math.tan(rotation.x * Math.PI / 180) + (position.y / position.z)) < 1e-9);
});

describe("scene file codec", () => {
  test("stores only the fields that differ from their defaults, and reads them back", () => {
    const file = sceneFile([
      actor("plain"),
      actor("moved", { visible: false, transform: at(1) }),
      folder("open"),
      folder("hidden", { visible: false })
    ]);
    const lit = { ...file, environment: DUSK };

    assert.deepEqual(JSON.parse(new TextDecoder().decode(SCENE_FILE.encode(file))), {
      version: 3,
      nodes: [
        { id: "plain", name: "plain", parentId: null, components: [] },
        {
          id: "moved",
          name: "moved",
          parentId: null,
          visible: false,
          transform: { position: { x: 1, y: 0, z: 0 } },
          components: []
        },
        { kind: "folder", id: "open", name: "open", parentId: null },
        { kind: "folder", id: "hidden", name: "hidden", parentId: null, visible: false }
      ]
    });
    assert.deepEqual(SCENE_FILE.decode(SCENE_FILE.encode(file)), file);
    assert.deepEqual(SCENE_FILE.decode(SCENE_FILE.encode(lit)), lit);
  });

  test("reads version 1, which lists actors and holds its environment inline", () => {
    const stored = {
      version: 1,
      environment: { background: null, fog: { kind: "none" } },
      actors: [
        { id: "A", name: "A", parentId: null, components: [] },
        { id: "B", name: "B", parentId: "A", visible: false, components: [] }
      ]
    };

    assert.deepEqual(
      SCENE_FILE.decode(encodeJSON(stored)),
      sceneFile([actor("A"), actor("B", { parentId: "A", visible: false })])
    );
  });
});
