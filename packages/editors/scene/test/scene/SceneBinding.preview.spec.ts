// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { SceneDocument } from "@jolly-pixel/asset.scene/client";
import {
  ActorComponent,
  Systems,
  type Actor
} from "@jolly-pixel/ecs";
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { ScenePreview } from "../../src/features/preview/ScenePreview.ts";
import { createPrefabScenes } from "../helpers/prefabScenes.ts";
import { createSceneBinding } from "../helpers/sceneBinding.ts";

class Slider extends ActorComponent {
  constructor(
    actor: Actor
  ) {
    super({ actor, typeName: "Slider" });
  }

  update(): void {
    const { position } = this.actor.transform.local;
    this.actor.transform.local.position = {
      ...position,
      x: position.x + 1
    };
  }
}

class Marker extends ActorComponent {
  constructor(
    actor: Actor
  ) {
    super({ actor, typeName: "Marker" });
  }
}

// CONSTANTS
const kMarker: Systems.ComponentDefinition<null, Marker> = {
  type: "Marker",
  parse: () => null,
  create: (actor) => actor.addComponentAndGet(Marker)
};
const kSlider: Systems.ComponentDefinition<null, Slider> = {
  type: "Slider",
  previewable: true,
  parse: () => null,
  create: (actor, _data, context) => (context.preview === true ?
    actor.addComponentAndGet(Slider) :
    null)
};

function createPreviewBinding() {
  const document = new SceneDocument();
  const added = document.addActor({
    name: "Platform",
    transform: { position: { x: 2, y: 0, z: 0 } },
    components: [{ id: "slide", type: "Slider", data: {}, assets: {} }]
  });
  assert.ok(added !== null);
  const id: string = added;
  const preferences = new Preferences();
  const preview = new ScenePreview(preferences);
  const bound = createSceneBinding(
    document,
    new Systems.ComponentDefinitions().register(kSlider, kMarker),
    createPrefabScenes().scenes,
    preview
  );
  function slide(): Slider | null {
    const component = bound.binding.component("slide");

    return component instanceof Slider ? component : null;
  }
  function x(): number | undefined {
    return bound.binding.actor(id)?.transform.local.position.x;
  }

  return { ...bound, document, id, preview, slide, x };
}

describe("SceneBinding preview", () => {
  test("builds previewed components and keeps the world animating while they run", () => {
    const { slide, animating, x } = createPreviewBinding();

    assert.ok(slide() instanceof Slider);
    assert.equal(animating(), true);
    slide()?.update();
    assert.equal(x(), 3);
  });

  test("puts actors back at their saved transform when the preview stops", () => {
    const { preview, slide, animating, x } = createPreviewBinding();
    slide()?.update();

    preview.stop();

    assert.equal(slide(), null);
    assert.equal(x(), 2);
    assert.equal(animating(), false);
  });

  test("holds a selected actor at its saved transform, and restarts it once released", () => {
    const { preview, id, slide, x } = createPreviewBinding();
    const before = slide();
    before?.update();

    preview.hold([id]);
    assert.equal(slide(), null);
    assert.equal(x(), 2);

    preview.hold([]);
    assert.ok(slide() instanceof Slider);
    assert.notStrictEqual(slide(), before);
  });

  test("freezes previewed components while paused, including ones built then", () => {
    const { preview, id, slide, animating } = createPreviewBinding();

    preview.pause();
    assert.equal(slide()?.needUpdate, false);
    assert.equal(animating(), false);

    preview.hold([id]);
    preview.hold([]);
    assert.equal(slide()?.needUpdate, false);

    preview.play();
    assert.equal(slide()?.needUpdate, true);
    assert.equal(animating(), true);
  });

  test("resumes previewed components where they paused", () => {
    const { preview, slide, x } = createPreviewBinding();
    const before = slide();
    before?.update();

    preview.pause();
    preview.play();

    assert.strictEqual(slide(), before);
    assert.equal(x(), 3);
  });

  test("restarts an actor's preview when the document moves it", () => {
    const { document, id, slide, x } = createPreviewBinding();
    const before = slide();
    before?.update();

    document.transform(id, { position: { x: 5, y: 0, z: 0 } });

    assert.notStrictEqual(slide(), before);
    assert.equal(before?.status, "destroyed");
    assert.equal(x(), 5);
  });

  test("restarts an actor's preview when another of its components is built", () => {
    const { document, id, slide } = createPreviewBinding();
    const before = slide();

    document.addComponent(id, { type: "Marker" });

    assert.ok(slide() instanceof Slider);
    assert.notStrictEqual(slide(), before);
  });
});
