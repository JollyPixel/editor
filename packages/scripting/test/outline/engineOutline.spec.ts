// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { readScriptOutline } from "@jolly-pixel/scripting";
import { loadScript } from "@jolly-pixel/scripting/three";

// CONSTANTS
const kScript = `
import { CameraComponent as View, ModelRenderer } from "@jolly-pixel/backend.three";
import { Behavior, Requires, SceneProperty } from "@jolly-pixel/ecs";

export class Idle extends Behavior {}

@Requires(View)
export class Player extends Behavior {
  @SceneProperty({ type: "number", label: "Speed", description: "Units per second" })
  speed = 1;

  @SceneProperty({ type: "string[]" })
  tags = ["hero"];

  hidden = 3;
}

@Requires(ModelRenderer)
export class Hero extends Player {
  @SceneProperty({ type: "boolean" })
  flying = false;

  @SceneProperty({ type: "number", label: "Pace" })
  speed = 4;
}
`;

test("the outline lists the own and inherited members the engine registers", async() => {
  const { Idle, ...decorated } = await loadScript(kScript, "scripts/Player.ts");
  const registered = Object.values(decorated).map((behavior) => {
    const metadata = Reflect.get(Object(behavior), Reflect.get(Symbol, "metadata"));
    const { properties, requirements } = metadata[Symbol.for("BehaviorMetadata")];

    return {
      name: Object(behavior).name,
      properties: Array.from(properties, ([key, { type, label, description }]) => {
        return { key, type, label, description };
      }),
      requires: Array.from(requirements, (required) => Object(required).name)
    };
  });

  const outline = await readScriptOutline(kScript);

  assert.deepEqual(
    Object.fromEntries(registered.map(({ name, properties, requires }) => [
      name,
      [properties.length, requires.length]
    ])),
    { Player: [2, 1], Hero: [3, 2] }
  );
  assert.deepEqual(
    new Map(outline?.behaviors.map(({ name, properties, requires }) => [
      name,
      {
        properties: properties.map(({ default: _, ...property }) => property),
        requires
      }
    ])),
    new Map([
      { name: Object(Idle).name, properties: [], requires: [] },
      ...registered
    ].map(({ name, ...members }) => [name, members]))
  );
});
