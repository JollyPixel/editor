// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { readScriptOutline } from "#src/outline/outliner/node.ts";

describe("readScriptOutline", () => {
  test("reads point gizmos and vector literals in axis order", async() => {
    const outline = await readScriptOutline(`
      export class Platform extends Behavior {
        @SceneProperty({ type: "Vector3", gizmo: "point" })
        end = { z: 2, x: -9, y: 1 };

        @SceneProperty({ type: "number", gizmo: "point" })
        speed = { x: 1, z: 2 };
      }
    `);
    assert.deepEqual(outline?.behaviors[0].properties, [
      { key: "end", label: "end", description: "", default: [-9, 1, 2], type: "Vector3", gizmo: "point" },
      { key: "speed", label: "speed", description: "", default: null, type: "number" }
    ]);
  });

  test("lists behaviors with their declared scene properties", async() => {
    const outline = await readScriptOutline(`
      export class Player extends Behavior {
        @SceneProperty({ type: "number", label: "Speed", description: "Units per second" })
        speed = 0.05;
        @SceneProperty({ type: "Actor" })
        target;
        @SceneProperty({ type: kType })
        computed = 1;
        @SceneProperty(kOptions)
        shared = 2;
        hidden = 3;
      }
      export class Idle extends ecs.Behavior {}
      export default class extends Behavior {}
      class Helper {
        value = 1;
      }
    `);

    assert.deepEqual(outline, {
      behaviors: [
        {
          name: "Player",
          certain: true,
          bases: ["Behavior"],
          requires: [],
          properties: [
            {
              key: "speed",
              type: "number",
              label: "Speed",
              description: "Units per second",
              default: 0.05
            },
            {
              key: "target",
              type: "Actor",
              label: "target",
              description: "",
              default: null
            }
          ],
          signals: [],
          methods: []
        },
        {
          name: "Idle",
          certain: true,
          bases: ["Behavior"],
          requires: [],
          properties: [],
          signals: [],
          methods: []
        }
      ]
    });
  });

  test("reads the literal defaults of scene properties, and null for any other", async() => {
    const cases: Array<[initializer: string, value: unknown]> = [
      ["-0.5", -0.5],
      ["true", true],
      ["`text`", "text"],
      ["(2 as number)", 2],
      ["null", null],
      ["-speed", null],
      ["[\"hero\", \"blue\"]", ["hero", "blue"]],
      ["[\"hero\", name]", null],
      ["new THREE.Vector3(1, -2, 3)", [1, -2, 3]],
      ["new THREE.Vector3(1, y, 3)", null],
      ["new THREE.Color(\"#ff8800\")", "#ff8800"],
      ["new Scalar(4)", [4]],
      ["Easing.create(\"quad\")", "quad"],
      ["Easing.from({ type: \"back\", \"overshoot\": 2 })", { type: "back", overshoot: 2 }],
      ["Easing.from({ type: makeType() })", null],
      ["Easing.from({ ...shared })", null],
      ["Easing.from({ [key]: 1 })", null],
      ["Easing.from(makeEase())", null]
    ];
    const properties = cases.map(
      ([initializer], index) => `@SceneProperty({ type: "any" }) p${index} = ${initializer};`
    );

    const outline = await readScriptOutline(`export class Defaults { ${properties.join("\n")} }`);

    assert.deepEqual(
      outline?.behaviors[0].properties.map((property, index) => [cases[index][0], property.default]),
      cases
    );
  });

  test("lists the signals and public methods of a behavior", async() => {
    const outline = await readScriptOutline(`
      export class Health extends Behavior {
        readonly damaged = new SignalEvent<[amount: number, source: string]>();
        readonly died: SignalEvent = new SignalEvent();
        healed: SignalEvent<[number]>;
        #secret = new SignalEvent();
        static created = new SignalEvent();

        heal(amount: number, quiet) {}
        protected regenerate() {}
        #reset() {}
        static spawn() {}
        bind() {} awake() {} start() {} update() {} fixedUpdate() {} destroy() {} onDestroy() {}
      }
    `);

    const [health] = outline?.behaviors ?? [];
    assert.deepEqual(health.signals, [
      {
        key: "damaged",
        params: [{ name: "amount", type: "number" }, { name: "source", type: "string" }]
      },
      { key: "died", params: [] },
      { key: "healed", params: [{ name: "arg0", type: "number" }] }
    ]);
    assert.deepEqual(health.methods, [
      {
        key: "heal",
        params: [{ name: "amount", type: "number" }, { name: "quiet", type: "" }]
      }
    ]);
  });

  test("lists the classes a behavior requires under their exported names, once each", async() => {
    const outline = await readScriptOutline(`
      import { RigidBody as Body, type Collider } from "@jolly-pixel/physics/ecs";
      import * as three from "@jolly-pixel/backend.three";
      import { Health } from "./Health.ts";

      @Requires(Body, three.ModelRenderer)
      @ecs.Requires(Health, Body, pick())
      export class Player extends Behavior {}

      @Other(Body)
      export class Idle extends Behavior {}
    `);

    assert.deepEqual(
      outline?.behaviors.map(({ name, requires }) => [name, requires]),
      [["Player", ["RigidBody", "ModelRenderer", "Health"]], ["Idle", []]]
    );
  });

  test("names the component class a property refers to", async() => {
    const outline = await readScriptOutline(`
      import { Door as Gate } from "./Door.ts";
      import * as three from "@jolly-pixel/backend.three";

      export class Lever extends Behavior {
        @SceneProperty({ type: "Actor" }) owner: Actor | null = null;
        @SceneProperty({ type: Gate, label: "Opens" }) door: Gate | null = null;
        @SceneProperty({ type: () => Lever }) next: Lever | null = null;
        @SceneProperty({ type: three.ModelRenderer }) model = null;
        @SceneProperty({ type: kType }) unknown = null;
      }
    `);

    assert.deepEqual(
      outline?.behaviors[0].properties.map(({ key: _key, description: _description, ...rest }) => rest),
      [
        { type: "Actor", label: "owner", default: null },
        { component: "Door", label: "Opens", default: null },
        { component: "Lever", label: "next", default: null },
        { component: "ModelRenderer", label: "model", default: null }
      ]
    );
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

  test("still reads the valid part of a script with syntax errors", async() => {
    const outline = await readScriptOutline(`
      export class Broken extends Behavior {
        @SceneProperty({ type: "boolean" })
        enabled = true;

        update() {
          if (
      }
    `);

    assert.deepEqual(outline?.behaviors[0]?.properties.map(({ key }) => key), ["enabled"]);
  });
});
