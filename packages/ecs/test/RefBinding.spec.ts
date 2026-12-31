// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  type Actor,
  Behavior,
  SignalEvent
} from "../src/index.ts";
import { HeadlessWorld } from "../src/systems/HeadlessWorld.ts";
import { OpenComponent } from "./helpers/actor/openComponent.ts";
import { Probe } from "./helpers/actor/probe.ts";

class Player extends Behavior {
  readonly respawned = new SignalEvent<[lives: number]>();
}

class Camera extends Behavior {
  readonly player = this.actor.componentRef(Player, { scope: "scene", actor: "Player" });
  readonly heard: number[] = [];

  start() {
    this.listen(this.player, (player) => player.respawned, this.onRespawn);
  }

  onRespawn(
    lives: number
  ) {
    this.heard.push(lives);
  }
}

function createStage() {
  const world = new HeadlessWorld();
  const log: string[] = [];
  const observer = world.createActor("observer").addComponentAndGet(OpenComponent);
  const target = world.createActor("target");
  let bound = 0;

  return {
    world,
    log,
    observer,
    target,
    addProbe: (label: string, actor: Actor = target) => {
      const probe = actor.addComponentAndGet(Probe, { log, label });
      probe.addTeardown(() => log.push(`${label}.destroyed`));

      return probe;
    },
    bind() {
      observer.bindTo(target.componentRef(Probe), () => {
        const id = ++bound;
        log.push(`bound ${id}`);

        return () => log.push(`released ${id}`);
      });
    },
    frame() {
      log.length = 0;
      world.sceneManager.beginFrame();
      world.sceneManager.update(0);
      world.sceneManager.endFrame();

      return [...log];
    }
  };
}

describe("ActorComponent.bindTo", () => {
  test("binds a started target once before it updates, and releases it before it is destroyed", () => {
    const { target, addProbe, bind, frame } = createStage();
    bind();
    assert.deepEqual(frame(), []);
    const first = addProbe("first");
    assert.deepEqual(frame(), ["first.start", "bound 1", "first.update"]);
    assert.deepEqual(frame(), ["first.update"]);
    target.removeComponent(first);
    addProbe("second");
    assert.deepEqual(frame(), ["released 1", "first.destroyed", "second.start", "bound 2", "second.update"]);
    target.destroy();
    assert.deepEqual(frame(), ["released 2", "second.destroyed"]);
    assert.deepEqual(frame(), []);
  });

  test("releases a target removed during the frame at its end, before it is destroyed", () => {
    const { target, addProbe, bind, frame } = createStage();
    bind();
    const first = addProbe("first");
    first.on.update = () => target.removeComponent(first);
    assert.deepEqual(frame().slice(-4), ["bound 1", "first.update", "released 1", "first.destroyed"]);
  });

  test("waits for a target spawned by a start hook to start", () => {
    const { world, log, observer, addProbe, frame } = createStage();
    observer.bindTo(observer.actor.actorRef("late"), (actor) => {
      log.push(`bound ${actor.name}`);
    });
    const spawner = addProbe("spawner");
    spawner.on.start = () => addProbe("spawned", world.createActor("late"));
    assert.deepEqual(frame(), ["spawner.awake", "spawner.start", "spawner.update"]);
    assert.deepEqual(frame(), [
      "spawned.awake",
      "spawned.start",
      "bound late",
      "spawner.update",
      "spawned.update"
    ]);
  });

  test("releases once and for good when its observer goes away", () => {
    const { observer, addProbe, bind, frame } = createStage();
    addProbe("probe");
    bind();
    frame();
    observer.actor.removeComponent(observer);
    assert.deepEqual(frame(), ["released 1", "probe.update"]);
    bind();
    assert.deepEqual(frame(), ["probe.update"]);
  });

  test("cleans up a setup that removes its own observer", () => {
    const { log, observer, target, addProbe, frame } = createStage();
    addProbe("probe");
    observer.bindTo(target.componentRef(Probe), () => {
      observer.actor.removeComponent(observer);

      return () => log.push("released");
    });
    assert.deepEqual(frame().filter((call) => call === "released"), ["released"]);
    assert.deepEqual(frame(), ["probe.update"]);
  });
});

describe("ActorComponent.listen to a live reference", () => {
  test("hears the current target only, from late binding through replacement", () => {
    const world = new HeadlessWorld();
    const { sceneManager } = world;
    function frame() {
      sceneManager.beginFrame();
      sceneManager.endFrame();
    }
    const camera = world.createActor("Camera").addComponentAndGet(Camera);
    frame();
    const first = world.createActor("Player").addComponentAndGet(Player);
    first.respawned.emit(9);
    frame();
    frame();
    first.respawned.emit(3);
    assert.deepEqual(camera.heard, [3]);
    first.actor.destroy();
    first.respawned.emit(8);
    const second = world.createActor("Player").addComponentAndGet(Player);
    second.respawned.emit(7);
    frame();
    first.respawned.emit(6);
    second.respawned.emit(2);
    assert.deepEqual(camera.heard, [3, 2]);
    second.actor.name = "Ghost";
    second.respawned.emit(5);
    camera.actor.destroy();
    second.actor.name = "Player";
    second.respawned.emit(4);
    assert.deepEqual(camera.heard, [3, 2]);
  });
});
