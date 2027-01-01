// Import Node.js Dependencies
import {
  after,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { SCRIPT_TYPE_FILES } from "@jolly-pixel/scripting/language";

// Import Internal Dependencies
import { ScriptLanguageService } from "#src/language/ScriptLanguageService.ts";

// CONSTANTS
const kScript = `import { Behavior, Easing, SceneProperty } from "@jolly-pixel/ecs";
import { InputCombination, type InputCondition } from "@jolly-pixel/controls";
import { Interpolated, lerpNumber } from "@jolly-pixel/loop";
import { AssetReference } from "@jolly-pixel/asset";
import { vec3 } from "@jolly-pixel/math";
import type { ColliderShape } from "@jolly-pixel/physics";
import { RigidBody } from "@jolly-pixel/physics/ecs";
import { Vector3 } from "three";
import { color } from "three/tsl";
import { Enemy } from "./Enemy.ts";

export class Player extends Behavior {
  @SceneProperty({ type: "Easing" })
  ease = Easing.create("quad");

  height: number = this.ease.evaluate(0.5);
  target = new Vector3();
  tint = color(1, 0, 0);
  enemy?: Enemy;
  level?: AssetReference<string>;
  offset = vec3.create(0, 1, 0);
  shape?: ColliderShape;
  jump: InputCondition = InputCombination.key("Space.pressed");
  #height = new Interpolated(0, lerpNumber);

  start() {
    const { loop } = this.actor.world;
    loop.timeScale = 0.5;
    loop.scheduler.fixedFps = 120;
    this.height = this.#height.at(0.5);
    loop.on("panic", ({ droppedMs }) => this.#height.reset(droppedMs));
  }

  update() {
    if (!this.jump.evaluate(this.actor.world.input)) {
      return;
    }
    this.actor.node.object3D.visible = true;
    this.actor.findComponent(RigidBody)?.body.applyImpulse({ x: 0, y: 1, z: 0 });
  }
}
`;

describe("ScriptLanguageService", () => {
  const service = new ScriptLanguageService(SCRIPT_TYPE_FILES, "scripts/Player.ts");
  after(() => service.dispose());

  test("checks a behavior against every module a script imports, ignoring other scripts", () => {
    assert.deepEqual(service.diagnostics(kScript), []);
  });

  test("types a component looked up by name, without importing its package", () => {
    const text = `import { Behavior } from "@jolly-pixel/ecs";

export class Map extends Behavior {
  readonly terrain = this.actor.componentRef("TerrainRenderer", { scope: "scene" });

  start() {
    this.actor.findComponent("VoxelRenderer")?.document.world;
    this.actor.findComponent("RigidBody")?.body.applyImpulse({ x: 0, y: 1, z: 0 });
    this.terrain.current?.view.root;
    this.actor.findComponent("Light")?.missing;
  }
}
`;

    assert.deepEqual(
      service.diagnostics(text).map(({ start, length }) => text.slice(start, start + length)),
      ["missing"]
    );
  });

  test("checks what a behavior owns can be disposed", () => {
    const text = `import { Behavior } from "@jolly-pixel/ecs";
import { OrbitFlyControls } from "@jolly-pixel/backend.three";
import { BoxGeometry, Vector3 } from "three";

export class Flock extends Behavior {
  awake() {
    this.own(this.actor.addComponentAndGet(OrbitFlyControls)).actor;
    this.own(new BoxGeometry()).computeVertexNormals();
    this.own({ [Symbol.dispose]() {} });
    this.own(new Vector3());
  }
}
`;

    assert.deepEqual(
      service.diagnostics(text).map(({ start, length }) => text.slice(start, start + length)),
      ["new Vector3()"]
    );
  });

  test("reports type errors, unresolved imports and syntax errors at their offset", () => {
    const text = [
      "const slow: number = null;",
      "import { missing } from \"missing-module\";",
      "missing(1 +);"
    ].join("\n");
    const [syntax, type, missing] = service.diagnostics(text);

    assert.deepEqual(type, {
      start: text.indexOf("slow"),
      length: "slow".length,
      severity: "error",
      message: "Type 'null' is not assignable to type 'number'.",
      code: "ts(2322)"
    });
    assert.equal(missing.code, "ts(2307)");
    assert.equal(syntax.start, text.indexOf(");"));
  });

  test("completes the members of an engine type that start with the typed word", () => {
    const text = kScript.replace("update() {\n", "update() {\n    this.actor.addCo\n");
    const offset = text.indexOf("addCo") + "addCo".length;

    const completions = service.completions(text, offset);

    assert.ok(completions.length > 0);
    for (const completion of completions) {
      assert.match(completion.name, /^addCo/i);
      assert.equal(completion.start, offset - "addCo".length);
      assert.equal(completion.length, "addCo".length);
    }
    assert.equal(service.completions("\n", 0).length, 100);
    assert.deepEqual(service.completions("// note", 5), []);
  });

  test("describes the symbol under an offset", () => {
    const info = service.quickInfo(kScript, kScript.indexOf("Vector3()") + 1);

    assert.equal(info?.start, kScript.indexOf("Vector3()"));
    assert.match(info?.signature ?? "", /Vector3\(x\?: number/);
    assert.equal(service.quickInfo("\n", 0), null);
  });
});
