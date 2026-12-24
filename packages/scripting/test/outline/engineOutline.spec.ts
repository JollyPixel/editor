// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { readScriptOutline } from "@jolly-pixel/scripting";
import { loadScript } from "@jolly-pixel/scripting/three";

// CONSTANTS
const kScript = `
import { Behavior, SceneProperty } from "@jolly-pixel/ecs";

export class Idle extends Behavior {}

export class Player extends Behavior {
  @SceneProperty({ type: "number", label: "Speed", description: "Units per second" })
  speed = 1;

  @SceneProperty({ type: "string[]" })
  tags = ["hero"];

  hidden = 3;
}
`;

test("the outline lists the behaviors and scene properties the engine registers", async() => {
  const { Idle, Player } = await loadScript(kScript, "scripts/Player.ts");
  const decorated = Reflect.get(Object(Player), Reflect.get(Symbol, "metadata"));
  const { properties } = decorated[Symbol.for("BehaviorMetadata")];

  const outline = await readScriptOutline(kScript);

  assert.equal(properties.size, 2);
  assert.deepEqual(
    outline?.behaviors.map((behavior) => [
      behavior.name,
      behavior.properties.map(({ default: _, ...property }) => property)
    ]),
    [
      [Object(Idle).name, []],
      [
        Object(Player).name,
        Array.from(properties, ([key, { type, label, description }]) => {
          return { key, type, label, description };
        })
      ]
    ]
  );
});
