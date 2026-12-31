// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { AssetReference } from "@jolly-pixel/asset";
import type { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import type { Model } from "../../../src/assets/loaders/parseModel.ts";
import { ModelAssetType } from "../../../src/assets/loaders/ModelAssetLoader.ts";
import {
  MODEL_DEFAULTS,
  ModelDefinition
} from "../../../src/components/renderers/model/ModelDefinition.ts";
import {
  ModelRenderer,
  type ModelRendererAnimationOptions
} from "../../../src/components/renderers/model/ModelRenderer.ts";
import { countDisposals } from "../../helpers/countDisposals.ts";
import { recordingShader } from "../../helpers/recordingShader.ts";
import {
  createTestContext,
  createTestWorld
} from "../../helpers/scene/testWorld.ts";

function createModel(
  ...clips: string[]
): Model {
  const object = new THREE.Group();
  object.add(
    new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()),
    new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial())
  );

  return {
    object,
    animations: clips.map((name) => new THREE.AnimationClip(name, 1, [
      new THREE.NumberKeyframeTrack(".rotation[y]", [0, 1], [0, Math.PI])
    ]))
  };
}

function defineModel(
  assets: Record<string, unknown>,
  animation = "",
  mode: Systems.SceneMode = "play"
) {
  const world = createTestWorld();
  const definition = new ModelDefinition();
  const renderer = definition.create(
    world.createActor("model"),
    definition.parse({ animation }),
    createTestContext(definition, assets, mode)
  );
  renderer?.awake();
  renderer?.update(0);

  return { world, renderer };
}

function animate(
  animations: ModelRendererAnimationOptions,
  ...clips: string[]
) {
  const renderer = createTestWorld().createActor("animated")
    .addComponentAndGet(ModelRenderer, { model: createModel(...clips), animations });
  renderer.awake();

  return renderer;
}

describe("Components.ModelDefinition", () => {
  test("plays the chosen clip in play mode only", () => {
    for (const [mode, clip, played] of [
      ["play", "spin", "spin"],
      ["edit", "spin", null],
      ["play", "walk", null]
    ] as const) {
      const { renderer } = defineModel({ model: createModel("spin") }, clip, mode);

      assert.equal(renderer?.animation.currentName, played, `${mode} ${clip}`);
    }
    assert.equal(defineModel({ model: null }).renderer, null);
  });

  test("renders every mesh with one shader material, disposed with the component", () => {
    const { shader, material } = recordingShader({}, true);
    const disposals = countDisposals(material);
    const { world, renderer } = defineModel({ model: createModel(), shader });
    assert.ok(renderer);

    assert.deepEqual(
      (renderer.group.children as THREE.Mesh[]).map((mesh) => mesh.material === material),
      [true, true]
    );
    assert.deepEqual([...world.keepAlives].map((keepAlive) => keepAlive()), [true]);
    renderer.actor.removeComponent(renderer);
    renderer.actor.world.sceneManager.endFrame();
    assert.strictEqual(world.keepAlives.size, 0);
    assert.strictEqual(disposals(), 1);
  });

  test("applies shadows and uniforms to the live model, before and after it awakes", () => {
    const definition = new ModelDefinition();
    const { shader, created, assigned } = recordingShader({ speed: 1 });
    const renderer = definition.create(
      createTestWorld().createActor("model"),
      definition.parse({ uniforms: { speed: 2 } }),
      createTestContext(definition, { model: createModel(), shader })
    );
    assert.ok(renderer);
    definition.apply(renderer, definition.parse({ castShadow: true }));
    renderer.awake();
    const { group } = renderer;
    assert.deepEqual(group.children.map((mesh) => mesh.castShadow), [true, true]);

    definition.apply(renderer, definition.parse({ receiveShadow: true, uniforms: { speed: 5 } }));
    assert.deepEqual(
      group.children.map((mesh) => [mesh.castShadow, mesh.receiveShadow]),
      [[false, true], [false, true]]
    );
    assert.deepEqual([created, assigned], [[{ speed: 2 }], [{ speed: 1 }, { speed: 5 }]]);
    assert.strictEqual(renderer.group, group);
  });
});

describe("Components.Renderers.ModelRenderer", () => {
  test("null shadows give every mesh back the flag it was loaded with", () => {
    const object = new THREE.Group().add(new THREE.Mesh(), new THREE.Mesh());
    object.children[0].castShadow = true;
    const renderer = createTestWorld().createActor("model").addComponentAndGet(ModelRenderer, {
      model: { object, animations: [] }
    });
    renderer.awake();
    const flags = [null, false, true, null].map((castShadow) => {
      renderer.configure({ castShadow });

      return renderer.group.children.map((mesh) => mesh.castShadow);
    });

    assert.deepEqual(flags, [[true, false], [false, false], [true, true], [true, false]]);
    assert.deepEqual(
      new ModelDefinition().parse({ castShadow: null }),
      { ...MODEL_DEFAULTS, castShadow: null, uniforms: {} }
    );
  });

  test("should give every actor its own copy of the loaded model, sharing its geometry", () => {
    const model = createModel();
    const geometryDisposals = countDisposals((model.object.children[0] as THREE.Mesh).geometry);
    const world = createTestWorld({ assetCoordinator: { get: () => model } });
    const [first, second] = ["first", "second"].map((name) => {
      const renderer = world.createActor(name).addComponentAndGet(ModelRenderer, {
        asset: new AssetReference("model", ModelAssetType)
      });
      renderer.awake();

      return renderer;
    });

    assert.notStrictEqual(first.group, model.object);
    assert.notStrictEqual(first.group, second.group);
    assert.strictEqual(first.group.parent, first.actor.node.object3D);
    assert.strictEqual(second.group.parent, second.actor.node.object3D);
    assert.strictEqual(model.object.parent, null);
    assert.strictEqual(first.needUpdate, false);

    first.actor.destroy();
    first.actor.world.sceneManager.endFrame();
    assert.strictEqual(first.group.parent, null);
    assert.strictEqual(geometryDisposals(), 0);
  });

  test("should override only the shadow flags its options set", () => {
    const model = createModel();
    const [loaded] = model.object.children;
    loaded.castShadow = true;
    loaded.receiveShadow = true;
    for (const [flags, expected] of [
      [{ castShadow: false }, [false, true]],
      [{ receiveShadow: false }, [true, false]]
    ] as const) {
      const renderer = createTestWorld().createActor("lit")
        .addComponentAndGet(ModelRenderer, { model, ...flags });
      renderer.awake();
      const [mesh] = renderer.group.children;

      assert.deepEqual([mesh.castShadow, mesh.receiveShadow], expected);
    }
  });

  test("should request updates only while a clip plays, and report its end", () => {
    const renderer = animate({}, "spin");
    const { animation } = renderer;
    const finished: string[] = [];
    animation.onFinished = (name) => finished.push(name);

    assert.strictEqual(renderer.needUpdate, false);
    animation.play("spin", { fadeInDuration: 0, loop: false });
    assert.strictEqual(renderer.needUpdate, true);
    renderer.update(0.5);
    assert.strictEqual(renderer.needUpdate, true);
    renderer.update(0.6);
    assert.strictEqual(renderer.needUpdate, false);
    assert.strictEqual(animation.state, "stopped");
    assert.deepEqual(finished, ["spin"]);
  });

  test("should hold its pose while paused, and fade out what it stops or replaces", () => {
    const renderer = animate({ default: "spin", fadeDuration: 0.2 }, "spin", "walk");
    const { animation, group } = renderer;
    renderer.update(0);
    renderer.update(0.3);
    const pose = group.rotation.y;
    assert.ok(pose > 0);

    animation.pause();
    assert.ok(animation.isPaused);
    renderer.update(0.1);
    assert.strictEqual(renderer.needUpdate, false);
    assert.strictEqual(group.rotation.y, pose);

    animation.resume();
    assert.ok(animation.isPlaying);
    assert.strictEqual(renderer.needUpdate, true);
    animation.play("walk");
    renderer.update(0.1);
    assert.strictEqual(animation.currentName, "walk");

    animation.stop({ fadeOutDuration: 0.5 });
    renderer.update(0.3);
    assert.strictEqual(animation.state, "stopped");
    assert.strictEqual(renderer.needUpdate, true);
    renderer.update(0.3);
    assert.strictEqual(renderer.needUpdate, false);
  });

  test("should bring back a clip that is fading out, and stop at once without a fade", () => {
    const renderer = animate({ default: "spin", fadeDuration: 0.2 }, "spin", "walk");
    const { animation } = renderer;
    renderer.update(0);
    animation.play("walk");
    renderer.update(0.05);
    animation.play("spin");
    renderer.update(0.05);
    renderer.update(0.3);
    const pose = renderer.group.rotation.y;
    renderer.update(0.1);
    assert.strictEqual(animation.currentName, "spin");
    assert.ok(renderer.group.rotation.y > pose);

    animation.stop();
    renderer.update(0);
    assert.deepEqual([animation.state, renderer.needUpdate], ["stopped", false]);
    animation.pause();
    animation.resume();
    assert.strictEqual(animation.state, "stopped");
  });

  test("should bind clips under the names its rewriter gives them", () => {
    const { animation } = animate({
      clipNameRewriter: (name) => name.replace("Armature|", "")
    }, "Armature|Spin");

    assert.doesNotThrow(() => animation.play("Spin"));
    assert.throws(
      () => animation.play("Armature|Spin"),
      { message: "Animation clip \"Armature|Spin\" not found!" }
    );
    animation.renameClips((name) => name.toLowerCase());
    assert.doesNotThrow(() => animation.play("spin"));
  });
});
