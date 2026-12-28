// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { HeadlessWorld } from "../src/systems/HeadlessWorld.ts";

function createTree() {
  const world = new HeadlessWorld();
  const player = world.createActor("Player");
  const body = world.createActor("Body", { parent: player });
  const mesh = world.createActor("Mesh_Body", { parent: body });
  const hand = world.createActor("RightHand", { parent: body });
  const weapon = world.createActor("Weapon", { parent: hand });
  const enemy = world.createActor("Enemy");
  const { tree } = world.sceneManager;

  return {
    tree, player, body, mesh, hand, weapon, enemy,
    names: (pattern: string) => Array.from(tree.findActors(pattern), ({ name }) => name)
  };
}

describe("ActorTree", () => {
  test("finds actors by glob, by name at any depth or along a path", () => {
    const { names } = createTree();
    const cases: [pattern: string, expected: string[]][] = [
      ["Mesh_*", ["Mesh_Body"]],
      ["?ody", ["Body"]],
      ["B.dy", []],
      ["**/RightHand/Weapon", ["Weapon"]],
      ["Player/**/Mesh_*", ["Mesh_Body"]],
      ["Player/*/RightHand", ["RightHand"]],
      ["Player/Body/**", ["Mesh_Body", "RightHand", "Weapon"]]
    ];
    for (const [pattern, expected] of cases) {
      assert.deepEqual(names(pattern), expected, pattern);
    }
  });

  test("finds one actor by name at any depth, or by a path from the root", () => {
    const { tree, player, weapon } = createTree();
    assert.equal(tree.findActor("Player"), player);
    assert.equal(tree.findActor("Weapon"), weapon);
    assert.equal(tree.findActor("Missing"), null);
    assert.equal(tree.findActor("Player/Body/RightHand/Weapon"), weapon);
    assert.equal(tree.findActor("RightHand/Weapon"), null);
  });

  test("finds a direct child by its exact name, whatever sits deeper", () => {
    const { tree, player, body, hand } = createTree();
    const nested = body.world.createActor("Weapon", { parent: hand });
    const direct = body.world.createActor("Weapon", { parent: body });
    assert.equal(body.findChild("Weapon"), direct);
    assert.equal(player.findChild("Weapon"), null);
    assert.equal(tree.findChild("Player"), player);
    assert.equal(tree.findChild("Player/Body"), null);
    direct.markDestructionPending();
    assert.equal(body.findChild("Weapon"), null);
    assert.equal(nested.pendingForDestruction, false);
  });

  test("skips pending actors, and never resolves a path through one", () => {
    const { tree, player, body, enemy, names } = createTree();
    body.markDestructionPending();
    enemy.markDestructionPending();
    assert.deepEqual([...tree], [player]);
    assert.equal(tree.findActor("Enemy"), null);
    assert.equal(tree.findActor("Player/Body/RightHand"), null);
    for (const pattern of ["Enem?", "Enemy/**", "Player/**/Weapon", "Player/Body/*"]) {
      assert.deepEqual(names(pattern), [], pattern);
    }
  });

  test("walks every actor depth-first with its parent", () => {
    const { tree, player, body, mesh, hand, weapon, enemy } = createTree();
    const belowPlayer = [[body, player], [mesh, body], [hand, body], [weapon, hand]];
    assert.deepEqual(
      Array.from(tree.walk(), ({ actor, parent }) => [actor, parent]),
      [[player, undefined], ...belowPlayer, [enemy, undefined]]
    );
    assert.deepEqual(
      Array.from(player.walk(), ({ actor, parent }) => [actor, parent]),
      belowPlayer
    );
    assert.deepEqual([...weapon.walk()], []);
  });
});
