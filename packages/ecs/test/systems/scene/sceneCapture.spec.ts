// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  type Actor,
  ActorComponent,
  Behavior,
  LayerMask,
  SceneProperty,
  ScriptDefinition
} from "../../../src/index.ts";
import { HeadlessWorld } from "../../../src/systems/HeadlessWorld.ts";
import {
  ComponentDefinitions,
  FileScene,
  type ComponentDefinition,
  type SceneComponentFile,
  type SceneFile
} from "../../../src/systems/scene/file/index.ts";
import { MARKERS_DEFINITION } from "../../helpers/scene/markers.ts";
import {
  createActorFile,
  createComponentFile
} from "../../helpers/scene/sceneFile.ts";

class Coin extends Behavior {
  value = 1;
}

class Patrol extends Behavior {
  speed = 1;
  target: Actor | null = null;
  leader: Patrol | null = null;
  loot: Coin | null = null;
}
SceneProperty({ type: "number" })(Patrol.prototype, "speed");
SceneProperty({ type: "Actor" })(Patrol.prototype, "target");
SceneProperty({ type: () => Patrol })(Patrol.prototype, "leader");
SceneProperty({ type: Coin })(Patrol.prototype, "loot");

// CONSTANTS
const kCoinDefinition: ComponentDefinition<number, Coin> = {
  type: "Coin",
  parse: (data) => Number(data.value),
  create: (actor, value) => Object.assign(actor.addComponentAndGet(Coin), { value }),
  owns: (component) => component instanceof Coin,
  capture: ({ value }) => {
    return { value };
  }
};
const kMarkers = createComponentFile("markers", "Markers", { spawn: 5 }, {
  map: { id: "island", kind: "texture" }
});

function createLevelFile(): SceneFile {
  return {
    version: 1,
    environment: { id: "dusk", kind: "environment" },
    actors: [
      createActorFile("hero", {
        components: [
          kMarkers,
          {
            ...createComponentFile("patrol", "Script", {
              behavior: "Patrol",
              properties: { speed: 2 }
            }),
            bindings: {
              "property:target": { actor: "door" },
              "property:leader": { component: "patrol" }
            }
          }
        ]
      }),
      createActorFile("hand", {
        parentId: "hero",
        anchor: { component: "markers", key: "spawn" }
      }),
      createActorFile("door", { visible: false })
    ]
  };
}

async function loadLevel(
  file: SceneFile
) {
  const world = new HeadlessWorld();
  const scene = new FileScene("level", file, {
    components: new ComponentDefinitions().register(
      MARKERS_DEFINITION,
      kCoinDefinition,
      new ScriptDefinition({ Patrol })
    )
  });
  await world.sceneManager.loadScene(scene).done;
  world.sceneManager.beginFrame();
  const [hero, door] = world.sceneManager.tree.children;
  const patrol = hero.findComponent(Patrol);
  assert.ok(patrol);

  return { world, scene, hero, door, patrol };
}

describe("FileScene.capture", () => {
  test("writes an untouched scene back as its file", async() => {
    const file = createLevelFile();
    const { scene } = await loadLevel(file);
    assert.deepEqual(JSON.parse(JSON.stringify(scene.capture())), file);
  });

  test("writes the live actors as they are now, which reload into the same state", async() => {
    const { world, scene, hero, door, patrol } = await loadLevel(createLevelFile());
    hero.transform.local.position = { x: 4, y: 0, z: 0 };
    door.layers = LayerMask.from([0, 5]);
    patrol.speed = 7;
    const coin = world.createActor("coin", { parent: hero });
    coin.addComponentAndGet(Coin).value = 3;
    new ActorComponent({ actor: coin, typeName: "Unowned" });
    world.createActor("gone").markDestructionPending();
    const capture = scene.capture();
    const { actors } = capture;
    assert.deepEqual(
      actors.map(({ id, name, parentId, layers }) => [id, name, parentId, layers]),
      [
        ["hero", "hero", null, undefined],
        ["hand", "hand", "hero", undefined],
        [coin.persistentId, "coin", "hero", undefined],
        ["door", "door", null, 0b100001]
      ]
    );
    assert.deepEqual(actors[2].components.map(({ type, data }) => [type, data]), [
      ["Coin", { value: 3 }]
    ]);
    const reloaded = await loadLevel(capture);
    assert.equal(reloaded.hero.transform.local.position.x, 4);
    assert.equal(reloaded.patrol.speed, 7);
    assert.equal(reloaded.patrol.target, reloaded.door);
    assert.equal(reloaded.hero.findComponentInChildren(Coin)?.value, 3);
    assert.deepEqual(reloaded.scene.capture().actors[0], actors[0]);
  });

  test("writes the targets references hold now, and drops those that are gone", async() => {
    const { world, scene, hero, door, patrol } = await loadLevel(createLevelFile());
    const coin = world.createActor("coin", { parent: door }).addComponentAndGet(Coin);
    patrol.target = hero;
    patrol.loot = coin;
    patrol.leader = null;
    const capture = scene.capture();
    const [, saved] = capture.actors[0].components;
    assert.deepEqual(saved.bindings, {
      "property:target": { actor: "hero" },
      "property:loot": { component: coin.persistentId }
    });
    const reloaded = await loadLevel(capture);
    assert.equal(reloaded.patrol.target, reloaded.hero);
    assert.equal(reloaded.patrol.loot, reloaded.door.findComponentInChildren(Coin));
    assert.equal(reloaded.patrol.leader, null);
    coin.actor.markDestructionPending();
    hero.markDestructionPending();
    assert.equal(scene.capture().actors[0].components[0]?.bindings, undefined);
  });
});

describe("ComponentDefinitions", () => {
  for (const [outcome, applied] of [["accepts", undefined], ["declines", false]] as const) {
    test(`captures the data last applied when apply ${outcome} the patch`, () => {
      const components = new ComponentDefinitions().register({
        type: "Label",
        parse: (data) => data,
        create: (actor) => new ActorComponent({ actor, typeName: "Label" }),
        apply: () => applied
      });
      const entry: SceneComponentFile = {
        ...createComponentFile("label", "Label", { text: "old" }),
        bindings: { banks: { component: "terrain", output: "slice" } }
      };
      const label = components.create(new HeadlessWorld().createActor("sign"), entry, {
        mode: "edit",
        preview: false,
        resolver: { resolve: () => null },
        scene: {
          actor: () => null,
          component: () => null
        }
      });
      assert.ok(label);
      const accepted = outcome === "accepts";
      assert.equal(components.apply(label, "Label", { text: "new" }), accepted);
      assert.equal(components.apply(label, "Unknown", { text: "new" }), false);
      assert.deepEqual(components.capture(label), {
        ...entry,
        data: { text: accepted ? "new" : "old" }
      });
    });
  }

  test("refuses two definitions of the same type", () => {
    assert.throws(
      () => new ComponentDefinitions().register(kCoinDefinition, kCoinDefinition),
      /Component type "Coin" is already registered/
    );
  });
});
