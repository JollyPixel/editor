// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { ComponentChange, SceneDocument } from "@jolly-pixel/asset.scene/client";
import {
  ActorComponent,
  Systems,
  type Actor
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import {
  at,
  component
} from "../helpers/levels.ts";
import { Probe } from "../helpers/probeComponents.ts";
import { createSceneBinding } from "../helpers/sceneBinding.ts";

class Slider extends ActorComponent {
  constructor(
    actor: Actor
  ) {
    super({ actor, typeName: "Slider" });
  }

  update(): void {
    const { local } = this.actor.transform;
    local.position = { ...local.position, x: local.position.x + 1 };
  }
}

// CONSTANTS
const kDefinitions = new Systems.ComponentDefinitions().register(
  {
    type: "Slider",
    previewable: true,
    parse: () => null,
    create: (actor, _data, { preview }) => (preview === true ? actor.addComponentAndGet(Slider) : null)
  },
  {
    type: "Marker",
    parse: () => null,
    create: (actor) => actor.addComponentAndGet(Probe, { label: "marker" })
  }
);

function slidingPlatform() {
  const document = new SceneDocument();
  document.addActor({
    id: "platform",
    name: "Platform",
    transform: { position: at(2) },
    components: [component("slide", "Slider"), component("drift", "Slider")]
  });
  const bound = createSceneBinding(document, kDefinitions);
  function slide() {
    return bound.binding.component("slide");
  }
  function x() {
    return bound.binding.actor("platform")?.transform.local.position.x;
  }
  const before = slide();
  assert.ok(before instanceof Slider);
  before.update();
  assert.deepEqual([x(), bound.animating()], [3, true]);

  return { ...bound, document, slide, x, before };
}

describe("SceneBinding preview", () => {
  test("restarts every behavior of an actor from its saved position when one changes", () => {
    const { binding, document, x, slide, before } = slidingPlatform();
    const drift = binding.component("drift");
    document.changeComponent("slide", new ComponentChange({
      data: { properties: { end: [9, 0, 0] } }
    }));
    assert.notStrictEqual(slide(), before);
    assert.notStrictEqual(binding.component("drift"), drift);
    assert.equal(x(), 2);
  });

  test("puts actors back at their saved transform when the preview stops", () => {
    const { preview, slide, animating, x } = slidingPlatform();

    preview.stop();

    assert.deepEqual([slide(), x(), animating()], [null, 2, false]);
  });

  test("holds a selected actor at its saved transform, and restarts it once released", () => {
    const { preview, slide, x, before } = slidingPlatform();

    preview.hold(["platform"]);
    assert.deepEqual([slide(), x()], [null, 2]);

    preview.hold([]);
    assert.ok(slide() instanceof Slider);
    assert.notStrictEqual(slide(), before);
  });

  test("freezes previewed components while paused, including ones built then, and resumes them", () => {
    const { preview, slide, animating, x, before } = slidingPlatform();

    preview.pause();
    assert.deepEqual([slide()?.needUpdate, animating()], [false, false]);
    preview.play();
    assert.strictEqual(slide(), before);
    assert.deepEqual([slide()?.needUpdate, animating(), x()], [true, true, 3]);

    preview.pause();
    preview.hold(["platform"]);
    preview.hold([]);
    assert.equal(slide()?.needUpdate, false);
  });

  test("restarts an actor's preview when the document moves it or builds another of its components", () => {
    const { document, slide, x, before } = slidingPlatform();

    document.transform("platform", { position: at(5) });
    const moved = slide();
    assert.notStrictEqual(moved, before);
    assert.equal(before.status, "destroyed");
    assert.equal(x(), 5);

    document.addComponent("platform", { type: "Marker" });
    assert.ok(slide() instanceof Slider);
    assert.notStrictEqual(slide(), moved);
  });
});
