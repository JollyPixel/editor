// Import Node.js Dependencies
import {
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  type Actor,
  ActorComponent,
  Behavior,
  type ComponentRef,
  type LiveRef,
  type RefTarget
} from "../src/index.ts";
import { HeadlessWorld } from "../src/systems/HeadlessWorld.ts";

class Body extends ActorComponent {
  constructor(
    actor: Actor
  ) {
    super({ actor, typeName: "Body" });
  }
}
class HeavyBody extends Body {}

class Mover extends Behavior {
  readonly body = this.actor.componentRef(Body);
}

function createScene() {
  const world = new HeadlessWorld();
  const level = world.createActor("Level");
  const player = world.createActor("Player", { parent: level });
  const hand = world.createActor("Hand", { parent: player });

  return { world, level, player, hand };
}

describe("Actor.componentRef", () => {
  test("follows a component of its actor from a field initializer, whatever comes and goes", () => {
    const { world, player } = createScene();
    const { body } = player.addComponentAndGet(Mover);
    assert.equal(body.current, null);
    const first = player.addComponentAndGet(Body);
    assert.equal(body.current, first);
    player.removeComponent(first);
    assert.equal(body.current, null);
    const second = player.addComponentAndGet(HeavyBody);
    assert.equal(body.current, second);
    world.sceneManager.endFrame();
    assert.equal(body.current, second);
    second.addTeardown(() => assert.equal(body.current, null));
    second.destroy();
    assert.equal(body.current, null);
    const third = player.addComponentAndGet(Body);
    assert.equal(body.current, third);
    player.markDestructionPending();
    assert.equal(third.status, "alive");
    assert.equal(body.current, null);
  });

  test("searches the descendants, ancestors or scene, never its own actor for the first two", () => {
    const { world, level, player, hand } = createScene();
    const [levelBody, playerBody, handBody] = [level, player, hand].map(
      (actor) => actor.addComponentAndGet(Body)
    );
    const strangerBody = world.createActor("Stranger").addComponentAndGet(HeavyBody);
    assert.equal(player.componentRef(Body, { scope: "descendants" }).current, handBody);
    assert.equal(player.componentRef(Body, { scope: "ancestors" }).current, levelBody);
    assert.equal(hand.componentRef(Body, { scope: "ancestors" }).current, playerBody);
    assert.equal(hand.componentRef(Body, { scope: "ancestors", actor: "Lev*" }).current, levelBody);
    assert.equal(hand.componentRef(HeavyBody, { scope: "scene" }).current, strangerBody);
    assert.equal(hand.componentRef("Body", { scope: "scene", actor: "Stranger" }).current, strangerBody);
    assert.equal(hand.componentRef(Body, { scope: "scene", actor: "Level/Player" }).current, playerBody);
    assert.equal(level.componentRef(Body, { scope: "descendants", actor: "Player/Hand" }).current, handBody);
  });

  test("looks past the actors of that name without the component", () => {
    const { world, player, hand } = createScene();
    const ref = hand.componentRef(Body, { scope: "scene", actor: "Player" });
    const twin = world.createActor("Player");
    const twinBody = twin.addComponentAndGet(Body);
    assert.equal(ref.current, twinBody);
    const playerBody = player.addComponentAndGet(Body);
    assert.equal(ref.current, playerBody);
    player.name = "Ghost";
    assert.equal(ref.current, twinBody);
    twin.destroy();
    assert.equal(ref.current, null);
  });

  test("stays on one actor when asked to that actor, even renamed or moved", () => {
    const { world, player } = createScene();
    const body = player.addComponentAndGet(Body);
    const ref: ComponentRef<Body> = player.componentRef(Body);
    world.createActor("Player").addComponent(Body);
    player.name = "Hero";
    player.reparent(null);
    assert.equal(ref.current, body);
    player.destroy();
    assert.equal(ref.current, null);
  });

  test("searches again only once the scene changed, even after a miss", () => {
    const { world, hand } = createScene();
    const search = mock.method(world.sceneManager.tree, "findActors");
    const ref = hand.componentRef(Body, { scope: "scene" });
    assert.equal(search.mock.callCount(), 0);
    assert.deepEqual([ref.current, ref.current], [null, null]);
    assert.equal(search.mock.callCount(), 1);
    const body = hand.addComponentAndGet(Body);
    assert.deepEqual([ref.current, ref.current], [body, body]);
    assert.equal(search.mock.callCount(), 2);
  });
});

test("A reference to an exact name does not walk the scene, unless several actors share it", () => {
  const { world, level, player, hand } = createScene();
  const walk = mock.method(world.sceneManager.tree, "walk");
  const ref = hand.actorRef("Player");
  assert.equal(ref.current, player);
  assert.equal(level.actorRef("Hand", { scope: "descendants" }).current, hand);
  assert.equal(hand.actorRef("Missing").current, null);
  assert.equal(walk.mock.callCount(), 0);
  world.createActor("Player");
  assert.equal(ref.current, player);
  assert.equal(walk.mock.callCount(), 1);
});

describe("Actor.actorRef", () => {
  test("follows the first live actor of that name in its scope", () => {
    const { world, level, player, hand } = createScene();
    const ref = hand.actorRef("Player");
    const parent = hand.actorRef("Player", { scope: "ancestors" });
    const child = level.actorRef("Hand", { scope: "descendants" });
    assert.deepEqual([ref.current, parent.current, child.current], [player, player, hand]);
    hand.reparent(null);
    assert.deepEqual([ref.current, parent.current, child.current], [player, null, null]);
    const spare = world.createActor("Player");
    player.markDestructionPending();
    assert.equal(ref.current, spare);
  });
});

test("Live references always agree with a fresh lookup, whatever happened to the scene", () => {
  let seed = 7;
  function pick(
    count: number
  ): number {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;

    return (seed >>> 8) % count;
  }
  const names = ["Player", "Hand", "Enemy"];
  const world = new HeadlessWorld();
  const { sceneManager } = world;
  const anchor = world.createActor("anchor", { parent: world.createActor("Player") });
  const lookups: (() => LiveRef<RefTarget>)[] = [
    () => anchor.componentRef(Body),
    () => anchor.componentRef(Body, { scope: "descendants" }),
    () => anchor.componentRef(HeavyBody, { scope: "ancestors" }),
    () => anchor.componentRef(Body, { scope: "scene", actor: "Player" }),
    () => anchor.actorRef("Hand"),
    () => anchor.actorRef("H?nd"),
    () => anchor.actorRef("Enemy", { scope: "descendants" }),
    () => anchor.actorRef("Player", { scope: "ancestors" })
  ];
  const refs = lookups.map((create) => create());
  let hits = 0;

  for (let step = 0; step < 1500; step++) {
    const actors = [...sceneManager.tree.findActors("*")];
    const target = actors[pick(actors.length)];
    const other = actors[pick(actors.length)];
    const [body] = target.components;
    const mutations: (() => unknown)[] = [
      () => world.createActor(names[pick(names.length)], { parent: target }),
      () => target.addComponent(pick(2) === 0 ? Body : HeavyBody),
      () => body && target.removeComponent(body),
      () => body?.destroy(),
      () => target !== anchor && (target.name = names[pick(names.length)]),
      () => target !== other && !target.hasDescendant(other) && target.reparent(other),
      () => target !== anchor && !target.hasDescendant(anchor) && target.markDestructionPending(),
      () => target !== anchor && !target.hasDescendant(anchor) && target.destroy(),
      () => sceneManager.endFrame()
    ];
    const mutation = pick(mutations.length);
    mutations[mutation]();
    for (const [index, ref] of refs.entries()) {
      const { current } = ref;
      hits += current === null ? 0 : 1;
      assert.equal(current, lookups[index]().current, `step ${step}, mutation ${mutation}, ref ${index}`);
    }
    assert.equal(anchor.actorRef("Hand").current, sceneManager.tree.findActor("Hand"));
    assert.equal(anchor.actorRef("Enemy", { scope: "descendants" }).current, anchor.findActor("Enemy"));
  }
  assert.ok(hits > 1000, `only ${hits} references resolved`);
});
