// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { Behavior } from "../../../src/index.ts";
import type {
  ComponentDefinition,
  SceneComponentFile
} from "../../../src/systems/scene/file/index.ts";
import { assertClose } from "../../helpers/assertClose.ts";
import { MarkersComponent } from "../../helpers/scene/markers.ts";
import {
  createActorFile,
  createComponentFile,
  createPrefabInstance,
  createPrefabs,
  transformAt
} from "../../helpers/scene/sceneFile.ts";
import { createInstance } from "../../helpers/scene/sceneInstance.ts";

class Heights extends Behavior {
  readonly fieldOutputs = { slice: "Slice" };
  fieldAt = () => null;
}

// CONSTANTS
const kSpawn = { component: "markers", key: "spawn" };
const kMap = createActorFile("map", {
  transform: transformAt(100, 0, 0),
  components: [createComponentFile("markers", "Markers", { spawn: 5 })]
});
const kHero = createActorFile("hero", {
  parentId: "map",
  anchor: kSpawn,
  transform: transformAt(0, 1, 0)
});
const kHeights: ComponentDefinition<null, Heights> = {
  type: "Heights",
  parse: () => null,
  create: (actor) => actor.addComponentAndGet(Heights)
};

describe("SceneInstance anchors", () => {
  function createAnchored() {
    const setup = createInstance({ actors: [kMap, kHero] });
    const markers = setup.instance.component("markers");
    assert.ok(markers instanceof MarkersComponent);

    return {
      ...setup,
      markers,
      assertPlaced(
        id: string,
        x: number,
        y: number
      ) {
        assertClose(setup.actor(id).transform.global.position, { x, y, z: 0 });
      }
    };
  }

  test("place a child relative to a marker of its parent, and follow it", () => {
    const { instance, markers, actor, assertPlaced } = createAnchored();
    let changes = 0;
    instance.on("anchorsChange", () => changes++);
    assert.equal(actor("hero").parent, actor("map"));
    assertPlaced("hero", 105, 1);
    markers.place("spawn", 8, 90);
    assertPlaced("hero", 108, 1);
    assertClose(actor("hero").transform.global.forward, { x: -1, y: 0, z: 0 });
    assert.equal(changes, 1);
    markers.remove("spawn");
    assertPlaced("hero", 100, 1);
    markers.place("spawn", 2);
    assertPlaced("hero", 102, 1);
    instance.removeComponent("markers");
    assertPlaced("hero", 100, 1);
    markers.place("spawn", 3);
    assertPlaced("hero", 100, 1);
    assert.equal(changes, 4);
  });

  test("move a child onto a marker and off it again", () => {
    const { instance, markers, actor, assertPlaced } = createAnchored();
    instance.add([createActorFile("coin", { parentId: "map" })]);
    instance.reparent("coin", "map", kSpawn);
    assertPlaced("coin", 105, 0);
    markers.place("spawn", 6);
    assertPlaced("coin", 106, 0);
    assertPlaced("hero", 106, 1);
    instance.reparent("coin", "map");
    assertPlaced("coin", 100, 0);
    assert.equal(actor("coin").parent, actor("map"));
  });

  test("are listed and found on their own actor only", () => {
    const { instance, markers, assertPlaced } = createAnchored();
    markers.place("exit", 9);
    assert.deepEqual(
      Array.from(instance.anchors("map"), ({ component, anchor }) => [component, anchor.key]),
      [["markers", "spawn"], ["markers", "exit"]]
    );
    assert.deepEqual([...instance.anchors("hero")], []);
    assert.equal(instance.findAnchor("map", kSpawn)?.pose.position.x, 5);
    assert.equal(instance.findAnchor("map", { ...kSpawn, key: "gone" }), null);
    instance.add([
      createActorFile("crate"),
      createActorFile("lid", { parentId: "crate", anchor: kSpawn })
    ]);
    assert.equal(instance.findAnchor("crate", kSpawn), null);
    assertPlaced("lid", 0, 0);
  });

  test("of a prefab's actors are scoped to the instance", () => {
    const { actor } = createInstance({
      prefabs: createPrefabs({ dungeon: [kMap, kHero] }),
      actors: [createPrefabInstance("level", "dungeon")]
    });
    assertClose(actor("level/hero").transform.global.position, { x: 105, y: 1, z: 0 });
  });
});

describe("SceneInstance bindings", () => {
  function banks(
    component: string
  ): Required<Pick<SceneComponentFile, "bindings">> {
    return { bindings: { banks: { component, output: "slice" } } };
  }

  test("read the source built now, whichever order they are built in", () => {
    const terrain = createComponentFile("terrain", "Heights");
    const { bindings } = banks("terrain");
    const { instance, tag } = createInstance({
      definitions: [kHeights],
      actors: [
        createActorFile("sea", {
          components: [{
            ...createComponentFile("water", "Tag"),
            bindings: { ...bindings, shore: { component: "water", output: "slice" }, foam: null }
          }]
        }),
        createActorFile("island", { components: [terrain] })
      ]
    });
    const { bindings: reader } = tag("water").built;
    const source = instance.component("terrain");
    assert.ok(source);
    assert.deepEqual(reader.field("banks"), { source, output: "slice" });
    for (const name of ["shore", "foam", "unknown"]) {
      assert.equal(reader.field(name), null, name);
    }
    instance.removeComponent("terrain");
    assert.equal(reader.field("banks"), null);
    instance.rebuildComponent("island", terrain);
    assert.notEqual(instance.component("terrain"), source);
    assert.equal(reader.field("banks")?.source, instance.component("terrain"));
  });

  test("stay inside each prefab instance, unless an override names another component", () => {
    const { instance, tag } = createInstance({
      definitions: [kHeights],
      prefabs: createPrefabs({
        island: [
          createActorFile("land", {
            components: [
              { ...createComponentFile("water", "Tag"), ...banks("terrain") },
              createComponentFile("terrain", "Heights")
            ]
          })
        ],
        bay: [createPrefabInstance("i", "island")],
        lagoon: [
          createPrefabInstance("i", "island", { components: { water: banks("reef") } }),
          createActorFile("shore", { components: [createComponentFile("reef", "Heights")] })
        ]
      }),
      actors: [
        createPrefabInstance("a", "island"),
        createPrefabInstance("b", "bay"),
        createPrefabInstance("l", "lagoon"),
        createActorFile("level", { components: [createComponentFile("sea", "Heights")] })
      ]
    });
    function assertBound(water: string, source: string) {
      const field = tag(water).built.bindings.field("banks");
      assert.ok(field, water);
      assert.equal(field.source, instance.component(source), water);
    }
    assertBound("a/water", "a/terrain");
    assertBound("b/i/water", "b/i/terrain");
    assertBound("l/i/water", "l/reef");
    const built = tag("b/i/water");
    instance.override("b", { components: { "i/water": banks("sea") } });
    assert.notEqual(tag("b/i/water"), built);
    assertBound("b/i/water", "sea");
  });
});
