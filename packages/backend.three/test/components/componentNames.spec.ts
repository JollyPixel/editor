// Import Node.js Dependencies
import {
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { AssetReference } from "@jolly-pixel/asset";
import type {
  Actor,
  ComponentTypes
} from "@jolly-pixel/ecs";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import {
  AudioListenerComponent,
  AudioListenerDefinition,
  AudioSourceComponent,
  AudioSourceDefinition,
  AudioZoneComponent,
  AudioZoneDefinition,
  CameraComponent,
  CameraDefinition,
  LightComponent,
  LightDefinition,
  MeshDefinition,
  MeshRenderer,
  ModelDefinition,
  ModelRenderer,
  SpriteRenderer,
  TextDefinition,
  TextRenderer,
  UINode,
  UIRenderer
} from "../../src/index.ts";
import { TEXTURE_ASSET } from "../../src/assets/loaders/TextureAssetLoader.ts";
import { installFakeAudioContext } from "../helpers/audio/FakeAudioContext.ts";
import { createTestWorld } from "../helpers/scene/testWorld.ts";

type Builders = {
  [TName in Exclude<keyof ComponentTypes, "ScriptBehavior" | "Points" | "RigidBody">]: (
    actor: Actor<any>
  ) => ComponentTypes[TName];
};

// CONSTANTS
const kBuilders: Builders = {
  AudioListener: (actor) => new AudioListenerComponent(actor),
  AudioSource: (actor) => new AudioSourceComponent(actor),
  AudioZone: (actor) => new AudioZoneComponent(actor),
  Camera: (actor) => new CameraComponent(actor),
  Light: (actor) => new LightComponent(actor),
  MeshRenderer: (actor) => new MeshRenderer(actor),
  ModelRenderer: (actor) => new ModelRenderer(actor, {
    model: { object: new THREE.Group(), animations: [] }
  }),
  SpriteRenderer: (actor) => new SpriteRenderer(actor, {
    texture: new AssetReference("sprite", TEXTURE_ASSET),
    tileHorizontal: 1,
    tileVertical: 1
  }),
  TextRenderer: (actor) => new TextRenderer(actor),
  UINode: (actor) => new UINode(actor),
  UIRenderer: (actor) => new UIRenderer(actor)
};

function createActor(): Actor<any> {
  const canvas = document.createElement("canvas");
  document.createElement("div").append(canvas);

  return createTestWorld({
    assetCoordinator: { get: () => new THREE.Texture() },
    renderer: Object.assign(new Emitter<Record<string, () => void>>(), {
      canvas,
      addRenderComponent: mock.fn(),
      removeRenderComponent: mock.fn()
    }),
    input: {
      screen: { bounds: { left: -1, right: 1, top: 1, bottom: -1 } }
    }
  }).createActor();
}

describe("Component names", () => {
  test("each registered type name finds the component it types", () => {
    installFakeAudioContext();
    for (const [name, build] of Object.entries(kBuilders)) {
      const actor = createActor();
      const component = build(actor);
      assert.ok(actor.findComponent(name) === component, name);
    }
  });

  test("each definition names the class it builds", () => {
    for (const [definition, component] of [
      [new AudioListenerDefinition(), AudioListenerComponent],
      [new AudioSourceDefinition(), AudioSourceComponent],
      [new AudioZoneDefinition(), AudioZoneComponent],
      [new CameraDefinition(), CameraComponent],
      [new LightDefinition(), LightComponent],
      [new MeshDefinition(), MeshRenderer],
      [new ModelDefinition(), ModelRenderer],
      [new TextDefinition(), TextRenderer]
    ] as const) {
      assert.equal(definition.className, component.name);
    }
  });
});
