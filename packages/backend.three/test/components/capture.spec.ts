// Import Node.js Dependencies
import {
  beforeEach,
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  AssetReference,
  type AssetType
} from "@jolly-pixel/asset";
import {
  Systems,
  type Actor,
  type ActorComponent
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import {
  AudioListenerComponent,
  AudioListenerDefinition,
  AudioSourceComponent,
  AudioSourceDefinition,
  AudioZoneComponent,
  AudioZoneDefinition,
  Camera3DControls,
  CameraComponent,
  CameraDefinition,
  LightComponent,
  LightDefinition,
  MeshDefinition,
  MeshRenderer,
  ModelAssetType,
  ModelDefinition,
  ModelRenderer,
  OrbitFlyControls,
  ShaderAssetType,
  TextDefinition,
  TextRenderer
} from "../../src/index.ts";
import { installFakeAudioContext } from "../helpers/audio/FakeAudioContext.ts";
import { recordingShader } from "../helpers/recordingShader.ts";
import { createTestWorld } from "../helpers/scene/testWorld.ts";

class Torch extends LightComponent<any> {}

function createDefinitions(): Systems.ComponentDefinitions {
  return new Systems.ComponentDefinitions().register(
    new AudioListenerDefinition(),
    new AudioSourceDefinition(),
    new AudioZoneDefinition(),
    new CameraDefinition(),
    new LightDefinition(),
    new MeshDefinition(),
    new ModelDefinition(),
    new TextDefinition()
  );
}

function createActor(
  loaded: ReadonlyMap<unknown, string> = new Map()
): Actor<any> {
  return createTestWorld({
    renderer: {
      addRenderComponent: mock.fn(),
      removeRenderComponent: mock.fn()
    },
    assetCoordinator: {
      findReference: (value: unknown, type: AssetType<unknown>) => {
        const id = loaded.get(value);

        return id === undefined ? null : new AssetReference(id, type);
      }
    }
  }).createActor();
}

function build(
  definitions: Systems.ComponentDefinitions,
  file: Pick<Systems.SceneComponentFile, "type" | "data"> & Partial<Systems.SceneComponentFile>,
  values: Readonly<Record<string, unknown>> = {}
): ActorComponent<any> {
  const component = definitions.create(
    createActor(),
    { id: "saved", assets: {}, ...file },
    {
      mode: "play",
      preview: false,
      resolver: { resolve: <TValue>({ id }: { id: string; }) => (values[id] ?? null) as TValue },
      scene: { actor: () => null, component: () => null }
    }
  );
  assert.ok(component);

  return component;
}

beforeEach(() => {
  installFakeAudioContext();
});

describe("Saving a component", () => {
  const definitions = createDefinitions();

  test("keeps what code changed, through a save and a load", () => {
    for (const [type, added, changed] of [
      ["AudioListener", new AudioListenerComponent(createActor()), {}],
      ["AudioSource", new AudioSourceComponent(createActor()).configure({ volume: 0.1 }), { volume: 0.1 }],
      ["AudioZone", new AudioZoneComponent(createActor()).configure({ radius: 9 }), { radius: 9 }],
      ["Camera", new CameraComponent(createActor()).configure({ fov: 80 }), { fov: 80 }],
      ["Light", new LightComponent(createActor()).configure({ intensity: 9 }), { intensity: 9 }],
      ["Mesh", new MeshRenderer(createActor()).configure({ castShadow: true }), { castShadow: true }],
      ["Text", new TextRenderer(createActor()).configure({ text: "Hi" }), { text: "Hi" }]
    ] as const) {
      const saved = definitions.capture(added);
      assert.strictEqual(saved?.type, type);
      assert.partialDeepStrictEqual(saved.data, changed);
      assert.deepEqual(definitions.capture(build(definitions, saved))?.data, saved.data, type);
    }
  });

  test("keeps the changes made to a component of the file", () => {
    const source = build(definitions, { type: "AudioSource", data: { volume: 1 } });
    assert.ok(source instanceof AudioSourceComponent);
    source.configure({ volume: 0.1 });

    assert.strictEqual(definitions.capture(source)?.data.volume, 0.1);
  });

  test("leaves out a subclass, which would come back as its base class", () => {
    const actor = createActor();
    for (const component of [
      new Torch(actor),
      new Camera3DControls(actor),
      new OrbitFlyControls(actor)
    ]) {
      assert.strictEqual(definitions.capture(component), null);
    }
  });

  test("keeps the uniforms set on a mesh and on a model, not the defaults of their shader", () => {
    const { shader } = recordingShader({
      speed: 1,
      glow: 2,
      tint: new THREE.Color("#ffffff"),
      map: new THREE.Texture()
    });
    const model = { object: new THREE.Group(), animations: [] };
    for (const type of ["Mesh", "Model"]) {
      const component = build(definitions, {
        type,
        data: { uniforms: { speed: 3, retired: 4 } },
        assets: {
          model: { id: "model", kind: "model" },
          shader: { id: "shader", kind: "shader" }
        }
      }, { model, shader });
      assert.ok(component instanceof MeshRenderer || component instanceof ModelRenderer);
      component.assignUniforms({ tint: new THREE.Color("#ff0000") });

      assert.deepEqual(definitions.capture(component)?.data.uniforms, {
        speed: 3,
        retired: 4,
        tint: "#ff0000"
      }, type);
    }
  });

  test("saves a model added by code with its assets, when they are assets of the project", () => {
    const object = new THREE.Group().add(new THREE.Mesh());
    object.children[0].castShadow = true;
    const model = { object, animations: [new THREE.AnimationClip("idle", 1, [])] };
    const { shader } = recordingShader();
    const options = { model, shader, animations: { default: "idle" } };
    const added = new ModelRenderer(createActor(new Map<unknown, string>([
      [model, "knight"],
      [shader, "glow"]
    ])), options);
    for (const start of [() => undefined, () => added.awake()]) {
      start();
      assert.deepEqual(definitions.capture(added)?.data, {
        animation: "idle",
        castShadow: null,
        receiveShadow: null
      });
    }
    assert.deepEqual(definitions.capture(added)?.assets, {
      model: { id: "knight", kind: ModelAssetType.kind.value },
      shader: { id: "glow", kind: ShaderAssetType.kind.value }
    });
    assert.strictEqual(definitions.capture(new ModelRenderer(createActor(), options)), null);
  });
});
