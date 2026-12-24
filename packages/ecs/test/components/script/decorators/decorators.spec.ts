// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as esbuild from "esbuild";

// Import Internal Dependencies
import {
  EditorPreview,
  InputListener,
  isEditorPreview,
  SceneActorComponent,
  SceneProperty,
  type ComponentClass
} from "../../../../src/index.ts";
import {
  getBehaviorMetadata
} from "../../../../src/components/script/decorators/BehaviorMetadata.ts";

type Declare = (
  decorators: Record<string, unknown>,
  sibling: unknown
) => Record<string, ComponentClass>;

// CONSTANTS
const kSource = `
export default function declare(decorators, Sibling) {
  const { SceneProperty, SceneActorComponent, InputListener, EditorPreview } = decorators;

  class Base {
    @SceneProperty({ type: "number" })
    speed = 1;
  }

  class Player extends Base {
    @SceneProperty({ type: "string", label: "Name", description: "Shown above the head" })
    name = "hero";

    @SceneActorComponent(Sibling)
    sibling;

    @InputListener("keyboard.down")
    onKeyDown() {}
  }

  @EditorPreview()
  class Platform extends Base {}

  class FastPlatform extends Platform {}

  return { Base, Player, Platform, FastPlatform };
}
`;

class Sibling {}

async function declareBehaviors(
  experimentalDecorators: boolean
) {
  const { code } = await esbuild.transform(kSource, {
    loader: "ts",
    format: "esm",
    target: "es2022",
    tsconfigRaw: { compilerOptions: { experimentalDecorators } }
  });
  const module = await import(`data:text/javascript,${encodeURIComponent(code)}`);
  const declare: Declare = module.default;

  return declare({ SceneProperty, SceneActorComponent, InputListener, EditorPreview }, Sibling);
}

describe("behavior decorators", () => {
  for (const mode of ["legacy", "standard"]) {
    test(`declare the members and preview of a ${mode} class without leaking into its base`, async() => {
      const declared = await declareBehaviors(mode === "legacy");
      const { Base, Player, Platform, FastPlatform } = declared;
      const player = getBehaviorMetadata(Player.prototype);
      const base = getBehaviorMetadata(Base.prototype);
      assert.ok(player);
      assert.ok(base);
      assert.deepEqual([...player.properties], [
        ["speed", { type: "number", label: "speed", description: "" }],
        ["name", { type: "string", label: "Name", description: "Shown above the head" }]
      ]);
      assert.deepEqual([...player.components], [["sibling", Sibling]]);
      assert.deepEqual(player.inputListeners, [
        { device: "keyboard", event: "down", methodName: "onKeyDown" }
      ]);
      assert.deepEqual([...base.properties.keys()], ["speed"]);
      assert.deepEqual(base.inputListeners, []);
      assert.deepEqual(
        [Platform, FastPlatform, Player, Base].map(isEditorPreview),
        [true, true, false, false]
      );
      assert.equal(getBehaviorMetadata(Platform.prototype)?.properties.has("speed"), true);
    });
  }

  test("refuse an unknown input device, and to decorate anything but a member", () => {
    assert.throws(
      () => InputListener("pedal.down" as any)(Sibling.prototype, "onPedal"),
      /Unknown input listener "pedal.down"/
    );
    assert.throws(
      () => SceneProperty({ type: "number" })(undefined as any, "speed" as any),
      /must decorate a class member/
    );
  });
});
