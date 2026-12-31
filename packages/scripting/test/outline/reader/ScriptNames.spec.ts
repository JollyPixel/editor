// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { readScriptOutline } from "#src/outline/outliner/node.ts";

describe("ScriptNames", () => {
  test("resolves decorators and signals through import aliases and namespaces", async() => {
    const outline = await readScriptOutline(`
      import {
        Behavior,
        Requires as Needs,
        SceneProperty as Prop,
        SignalEvent as Signal
      } from "@jolly-pixel/ecs";
      import * as ecs from "@jolly-pixel/ecs";
      import { Other as SignalEvent } from "./Other.ts";

      @Needs(Body)
      export class Player extends Behavior {
        @Prop({ type: "number" }) speed = 1;
        @ecs.SceneProperty({ type: "number" }) health = 2;
        hit = new Signal<[amount: number]>();
        died: ecs.SignalEvent<[string]>;
        other = new SignalEvent();
      }
    `);

    const [player] = outline?.behaviors ?? [];
    assert.deepEqual(player.requires, ["Body"]);
    assert.deepEqual(player.properties.map(({ key }) => key), ["speed", "health"]);
    assert.deepEqual(player.signals, [
      { key: "hit", params: [{ name: "amount", type: "number" }] },
      { key: "died", params: [{ name: "arg0", type: "string" }] }
    ]);
  });

  test("lists the classes a behavior extends, nearest first", async() => {
    const outline = await readScriptOutline(`
      import { Door as Gate } from "./Door.ts";

      class IronDoor extends Gate {}
      export class Vault extends IronDoor {}
    `);

    assert.deepEqual(outline?.behaviors.map(({ name, bases }) => [name, bases]), [
      ["Vault", ["IronDoor", "Door"]]
    ]);
  });

  test("follows a parent class named like the import it extends", async() => {
    const outline = await readScriptOutline(`
      import { Behavior as Base } from "@jolly-pixel/ecs";
      import { Door as BaseDoor } from "./Door.ts";

      class Behavior extends Base {}
      class Door extends BaseDoor {}
      export class Player extends Behavior {}
      export class Vault extends Door {}
      export class Loop extends Knot {}
      class Knot extends Loop {}
    `);

    assert.deepEqual(outline?.behaviors.map(({ name, certain, bases }) => [name, certain, bases]), [
      ["Player", true, ["Behavior"]],
      ["Vault", false, ["Door"]]
    ]);
  });

  test("lists only the classes a scene can create, under their exported names", async() => {
    const outline = await readScriptOutline(`
      import { Behavior as Base } from "@jolly-pixel/ecs";

      class Helper extends Base {}
      export abstract class Enemy extends Base {}
      export class Orc extends Enemy {}
      export default class Main extends Base {}
      class Late extends Base {}
      class Hidden extends Base {}
      export { Late as Boss, Late as default };
      export type { Hidden };
    `);

    assert.deepEqual(outline?.behaviors.map(({ name }) => name), ["Orc", "Boss"]);
  });

  test("is not certain of a class whose parent it cannot read, and skips the others", async() => {
    const outline = await readScriptOutline(`
      import { Object3D } from "three";
      import * as three from "three";
      import { Enemy } from "./enemy.ts";
      import * as doors from "./doors.ts";

      export class Boss extends Enemy {}
      export class Gate extends doors.Door {}
      export class Mixed extends movable(Behavior) {}
      export class Lamp extends Enemy {
        @SceneProperty({ type: "number" }) power = 1;
      }
      export class Tree extends Object3D {}
      export class Rock extends three.Mesh {}
      export class Score {}
    `);

    assert.deepEqual(outline?.behaviors.map(({ name, certain }) => [name, certain]), [
      ["Boss", false],
      ["Gate", false],
      ["Mixed", false],
      ["Lamp", true]
    ]);
  });
});
