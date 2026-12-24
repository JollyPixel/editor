// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { World } from "../../../src/systems/World.ts";
import { Probe } from "../../helpers/actor/probe.ts";
import { createSceneWorld } from "../../helpers/scene/recordedScene.ts";

describe("SceneManager activation", () => {
  test("tears the previous scene down before it awakes and starts the next one", () => {
    const { world, sceneManager, calls, createScene, activate } = createSceneWorld();
    sceneManager.on("sceneChanged", ({ name }) => calls.push(`changed ${name}`));
    sceneManager.on("sceneDestroyed", ({ name }) => calls.push(`destroyed ${name}`));
    const worlds: World[] = [];
    const first = createScene("a", {
      awake: () => worlds.push(first.world)
    });
    activate(first);
    activate(createScene("b"));
    assert.deepEqual(worlds, [world]);
    assert.deepEqual(calls, [
      "a.awake",
      "changed a",
      "a.start",
      "destroyed a",
      "a.destroy",
      "b.awake",
      "changed b",
      "b.start"
    ]);
  });

  test("destroys the actors of the previous scene and drops their pending work", () => {
    const { world, sceneManager, createScene, activate } = createSceneWorld();
    activate(createScene("a", { awake: () => world.createActor("spawned") }));
    const unstarted = world.createActor("unstarted").addComponentAndGet(Probe);
    const removed = world.createActor("removed").addComponentAndGet(Probe);
    removed.markDestructionPending();
    world.createActor("pending", { persistent: true }).markDestructionPending();
    assert.notEqual(sceneManager.findActor("spawned"), null);
    activate(createScene("b"));
    sceneManager.beginFrame();
    sceneManager.endFrame();
    assert.deepEqual(sceneManager.tree.children, []);
    assert.deepEqual([...unstarted.log, ...removed.log], []);
  });

  test("keeps a persistent root with its children, updates and pending removals", () => {
    const { world, sceneManager, createScene, activate } = createSceneWorld();
    const player = world.createActor("player", { persistent: true });
    const hand = world.createActor("hand", { parent: player });
    const lost = world.createActor("lost", { parent: player });
    const probe = player.addComponentAndGet(Probe);
    const removed = player.addComponentAndGet(Probe);
    activate(createScene("a"));
    removed.markDestructionPending();
    lost.markDestructionPending();
    activate(createScene("b"));
    sceneManager.update(0);
    sceneManager.endFrame();
    assert.deepEqual(sceneManager.tree.children, [player]);
    assert.deepEqual(player.children, [hand]);
    assert.equal(removed.status, "destroyed");
    assert.deepEqual(probe.log, ["player.awake", "player.start", "player.update"]);
  });

  test("updates the scene after its actors", () => {
    const { world, sceneManager, calls, createScene, activate } = createSceneWorld();
    activate(createScene("level"));
    world.createActor("actor").addComponent(Probe, { log: calls });
    sceneManager.beginFrame();
    calls.length = 0;
    sceneManager.fixedUpdate(0.5);
    sceneManager.update(0.25);
    assert.deepEqual(calls, [
      "actor.fixedUpdate",
      "level.fixedUpdate 0.5",
      "actor.update",
      "level.update 0.25"
    ]);
  });
});

describe("SceneManager.unloadScene", () => {
  test("tears the current scene and its actors down at once, only once", () => {
    const { world, sceneManager, calls, createScene, activate } = createSceneWorld();
    const level = createScene("level", { awake: () => world.createActor("floor") });
    sceneManager.on("sceneDestroyed", ({ name }) => calls.push(`destroyed ${name}`));
    activate(level);
    calls.length = 0;
    sceneManager.unloadScene(createScene("other"));
    assert.equal(sceneManager.currentScene, level);
    sceneManager.unloadScene(level);
    sceneManager.unloadScene(level);
    assert.deepEqual(calls, ["destroyed level", "level.destroy"]);
    assert.equal(sceneManager.findActor("floor"), null);
    assert.equal(sceneManager.currentScene, null);
  });

  test("cancels a pending load of that scene only", async() => {
    const { sceneManager, assets, calls, createScene } = createSceneWorld(["a"]);
    const level = createScene("level", { assets: [assets.reference("a")] });
    const load = sceneManager.loadScene(level);
    sceneManager.unloadScene(createScene("other"));
    assert.equal(load.status, "loading");
    sceneManager.unloadScene(level);
    assert.equal(load.status, "cancelled");
    assets.resolve("a");
    await assert.rejects(load.done);
    sceneManager.beginFrame();
    assert.deepEqual(calls, []);
    assert.equal(sceneManager.currentScene, null);
  });

  test("skips the torn-down actors and scene for the rest of the frame", () => {
    const { world, sceneManager, calls, createScene, activate } = createSceneWorld();
    const level = createScene("level");
    activate(level);
    world.createActor("first").addComponent(Probe, {
      log: calls,
      on: { update: () => sceneManager.unloadScene(level) }
    });
    world.createActor("second").addComponent(Probe, { log: calls });
    sceneManager.beginFrame();
    calls.length = 0;
    sceneManager.update(0);
    sceneManager.fixedUpdate(0);
    sceneManager.endFrame();
    assert.deepEqual(calls, ["first.update", "level.destroy"]);
  });
});

test("Scene freezes its assets, named groups flattened, and logs under its name", () => {
  const { assets, createScene, activate } = createSceneWorld(["title", "intro", "ending"]);
  const [title, intro, ending] = ["title", "intro", "ending"].map(assets.reference);
  const scene = createScene("level.1", { assets: [title, { intro, ending }] });
  assert.deepEqual(scene.assets, [title, intro, ending]);
  assert.equal(Object.isFrozen(scene.assets), true);
  const menu = createScene("menu.main");
  activate(menu);
  assert.equal(menu.logger.namespace, "scene.menu-main");
});
