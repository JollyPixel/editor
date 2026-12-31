// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  createActorFile,
  createComponentFile,
  createPrefabInstance,
  createPrefabs,
  createTemplateFile
} from "../../helpers/scene/sceneFile.ts";
import {
  ALARM,
  createSignalGame,
  door,
  lever,
  Lever,
  OPEN
} from "../../helpers/scene/signalGame.ts";

describe("scene connections", () => {
  test("call a method of the target's definition without the signal's arguments", async() => {
    const game = createSignalGame();
    await game.load(lever({ ...OPEN, method: "ring" }, OPEN), door());
    game.pull();
    assert.deepEqual(game.calls(), [["ring"], [4]]);
  });

  test("show, hide, toggle or destroy an actor, until it is destroyed", async() => {
    const game = createSignalGame();
    await game.load(
      lever({ signal: "pulled", actor: "door", action: "toggle" }),
      door(),
      createActorFile("lamp", { visible: false }),
      createActorFile("spawner", {
        components: [{
          ...createComponentFile("spawner", "Lever"),
          connections: [
            { id: "c1", signal: "pulled", actor: "lamp", action: "show" },
            { id: "c2", signal: "pulled", actor: "door", action: "hide" },
            { id: "c3", signal: "pulled", actor: "door", action: "destroy" }
          ]
        }]
      })
    );
    const { transform } = game.actor("door");
    game.pull();
    assert.equal(transform.visible, false);
    game.pull();
    assert.equal(transform.visible, true);

    game.pull("spawner");
    assert.equal(game.actor("lamp").transform.visible, true);
    game.world.sceneManager.endFrame();
    assert.equal(game.world.sceneManager.findActor("door"), null);
    game.pull();
    assert.equal(transform.visible, false);
  });

  test("emit a game signal, that other components listen to until they are destroyed", async() => {
    const game = createSignalGame();
    await game.load(
      lever({ signal: "pulled", emit: ALARM }),
      door(
        { id: "c1", on: ALARM, target: "door", method: "open" },
        { id: "c2", on: ALARM, actor: "door", action: "hide" }
      )
    );
    const calls = game.calls();
    const { transform } = game.actor("door");
    game.pull();
    assert.deepEqual(calls, [[4]]);
    assert.equal(transform.visible, false);

    await game.load();
    game.alarm.emit(5);
    assert.deepEqual(calls, [[4]]);
  });

  test("warn about a game signal, a script or an actor that is gone", async() => {
    const game = createSignalGame();
    await game.load(lever(
      { signal: "pulled", emit: { ...ALARM, name: "gone" } },
      { signal: "pulled", emit: { ...ALARM, name: "notSignal" } },
      { signal: "pulled", emit: { ...ALARM, script: { id: "gone", kind: "script" } } },
      { signal: "pulled", actor: "gone", action: "hide" }
    ));
    assert.deepEqual(game.warnings.map(([message]) => String(message).split(": ").at(-1)), [
      "game signal not found",
      "game signal not found",
      "script not found",
      "actor not built"
    ]);
  });

  test("still reach their target when emitted while the emitter is destroyed", async() => {
    const game = createSignalGame();
    await game.load(lever(OPEN), door());
    const component = game.actor("lever").findComponent(Lever);
    assert.ok(component);
    component.lastForce = 7;
    game.actor("lever").destroy();
    game.world.sceneManager.endFrame();
    component.pulled.emit(8);
    assert.deepEqual(game.calls(), [[7]]);
  });
});

describe("connections of an instance", () => {
  test("add, replace and remove those of its prefab, and reach the scene around it", async() => {
    const game = createSignalGame({
      prefabs: createPrefabs({
        keep: [lever(OPEN, { ...OPEN, method: "ring" }), door()],
        castle: [
          createPrefabInstance("east", "keep", {
            components: {
              lever: {
                connections: {
                  c0: null,
                  out: { signal: "pulled", target: "gate", method: "open" },
                  vanish: { signal: "pulled", actor: "gate", action: "hide" }
                }
              }
            }
          }),
          createActorFile("gate", { components: [createComponentFile("gate", "Door")] })
        ]
      })
    });
    await game.load(
      createPrefabInstance("home", "castle", {
        components: {
          "east/lever": { connections: { c1: { ...OPEN, target: "bell" } } }
        }
      }),
      createActorFile("bell", { components: [createComponentFile("bell", "Door")] })
    );
    game.pull("home/east/lever");
    assert.deepEqual(
      ["home/east/door", "home/gate", "bell"].map((path) => game.calls(path)),
      [[], [[4]], [[4]]]
    );
    assert.equal(game.actor("home/gate").transform.visible, false);
  });

  test("follow the root of a template to each instance", async() => {
    const game = createSignalGame({
      templates: [createTemplateFile("trap", {
        components: [
          {
            ...createComponentFile("lever", "Lever"),
            connections: [{ id: "c0", signal: "pulled", actor: "trap", action: "hide" }]
          }
        ]
      })]
    });
    await game.load(
      createActorFile("trap-1", { template: { id: "trap" } }),
      createActorFile("trap-2", { template: { id: "trap" } })
    );
    game.pull("trap-1");
    assert.deepEqual(
      ["trap-1", "trap-2"].map((id) => game.actor(id).transform.visible),
      [false, true]
    );
  });
});
