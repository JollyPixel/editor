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
  ActorComponent,
  LayerMask,
  Systems
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import {
  CameraComponent,
  type CameraOptions
} from "../../../src/components/camera/Camera.ts";
import {
  Camera3DControls,
  type Camera3DControlsOptions
} from "../../../src/components/camera/Camera3DControls.ts";
import { CameraDefinition } from "../../../src/components/camera/CameraDefinition.ts";
import { installFakeAudioContext } from "../../helpers/audio/FakeAudioContext.ts";
import {
  createTestContext,
  createTestWorld
} from "../../helpers/scene/testWorld.ts";

// CONSTANTS
const kCanvas = new Systems.CanvasDimensions(800, 600);

function createCameraWorld() {
  const held = new Set<string>();
  const world = createTestWorld({
    renderer: {
      addRenderComponent: mock.fn(),
      removeRenderComponent: mock.fn()
    },
    input: {
      keyboard: { isDown: (key: string) => held.has(key) },
      mouse: {
        isDown: (button: string) => held.has(button),
        viewportDelta: () => {
          return { x: 0.5, y: 4 };
        }
      }
    },
    time: { delta: 0, unscaledDelta: 0.1 }
  });

  return { held, world, actor: world.createActor("camera") };
}

function createCamera(
  options: CameraOptions = {}
) {
  const { actor, world } = createCameraWorld();

  return { actor, renderer: world.renderer, camera: new CameraComponent(actor, options) };
}

beforeEach(() => {
  installFakeAudioContext();
});

describe("Components.Camera.CameraComponent", () => {
  test("should take its pose from the actor, moving its listener along", () => {
    const { actor, camera } = createCamera({ addAudioListener: true });
    const { threeCamera } = camera;
    actor.transform.local.position = { x: 10, y: 2, z: -4 };
    actor.transform.lookAt({ x: 0, y: 0, z: 0 });
    camera.prepareRender(kCanvas);
    const { matrixWorld, quaternion } = actor.node.object3D;

    assert.strictEqual(threeCamera.matrixWorldAutoUpdate, false);
    assert.deepStrictEqual(threeCamera.matrixWorld.elements, matrixWorld.elements);
    assert.deepStrictEqual(threeCamera.position.toArray(), [10, 2, -4]);
    assert.ok(threeCamera.quaternion.angleTo(quaternion) < 1e-6);
    assert.deepStrictEqual(
      threeCamera.matrixWorldInverse.elements,
      matrixWorld.clone().invert().elements
    );
    assert.deepStrictEqual(
      new THREE.Vector3().setFromMatrixPosition(threeCamera.children[0].matrixWorld).toArray(),
      [10, 2, -4]
    );
  });

  test("should keep the settings and the three.js camera configure() does not change", () => {
    const { camera } = createCamera({ fov: 60, depth: 2 });
    const { threeCamera } = camera;
    camera.configure({ near: 1, projectionMode: "perspective" });

    assert.partialDeepStrictEqual(camera.settings, { fov: 60, near: 1, far: 10000 });
    assert.strictEqual(camera.depth, 2);
    assert.strictEqual(camera.threeCamera, threeCamera);
  });

  test("should carry its state over to the camera of another projection", () => {
    const { camera, renderer } = createCamera({
      addAudioListener: true,
      cullingMask: LayerMask.from([0, 3])
    });
    const [listener] = camera.threeCamera.children;
    camera.awake();
    camera.configure({ projectionMode: "orthographic" });
    const { threeCamera } = camera;

    assert.ok(threeCamera instanceof THREE.OrthographicCamera);
    assert.strictEqual(threeCamera.matrixWorldAutoUpdate, false);
    assert.strictEqual(threeCamera.layers.mask, 0b1001);
    assert.deepStrictEqual(threeCamera.children, [listener]);
    assert.strictEqual(renderer.addRenderComponent.mock.callCount(), 1);
    assert.strictEqual(renderer.removeRenderComponent.mock.callCount(), 0);
  });

  test("should draw every layer by default and take a mask as bits", () => {
    const { camera } = createCamera();
    assert.strictEqual(camera.threeCamera.layers.mask, LayerMask.ALL.bits | 0);
    camera.configure({ cullingMask: 0b100 });
    assert.deepEqual([...camera.cullingMask.layers()], [2]);
    assert.strictEqual(camera.threeCamera.layers.mask, 0b100);
  });

  test("should unregister from the renderer once", () => {
    const { camera, renderer } = createCamera();
    camera.awake();
    camera.destroy();
    camera.destroy();

    assert.deepStrictEqual(
      renderer.removeRenderComponent.mock.calls.map((call) => call.arguments),
      [[camera]]
    );
  });

  test("should render directly unless given a post-processing", () => {
    function postProcessing(): THREE.Node {
      return new THREE.Node();
    }

    assert.strictEqual(createCamera().camera.postProcessing, null);
    assert.strictEqual(createCamera({ postProcessing }).camera.postProcessing, postProcessing);
  });
});

describe("Components.Camera.Camera3DControls", () => {
  function createControls(
    options: Camera3DControlsOptions = {}
  ) {
    const { held, actor } = createCameraWorld();

    return { held, actor, controls: new Camera3DControls(actor, options) };
  }

  test("should forward the camera options", () => {
    const viewport = { x: 0, y: 0, width: 0.5, height: 1 };
    const { controls } = createControls({ near: 2, far: 4096, fov: 75, depth: 3, viewport });
    assert.partialDeepStrictEqual(controls.settings, { near: 2, far: 4096, fov: 75 });
    assert.deepStrictEqual([controls.camera.far, controls.camera.fov], [4096, 75]);
    assert.deepStrictEqual(
      [controls.depth, controls.viewport],
      [3, new Systems.Viewport(viewport)]
    );

    const orthographic = createControls({
      projectionMode: "orthographic",
      orthographicScale: 12
    }).controls;
    assert.strictEqual(orthographic.settings.orthographicScale, 12);
    assert.ok(orthographic.threeCamera instanceof THREE.OrthographicCamera);
  });

  test("should attach an audio listener unless told not to", () => {
    for (const [options, count] of [[{}, 1], [{ addAudioListener: false }, 0]] as const) {
      assert.strictEqual(createControls(options).controls.threeCamera.children.length, count);
    }
  });

  test("should move the actor along the held keys while game time is paused", () => {
    for (const [key, expected] of [
      ["KeyW", [0, 0, -1]],
      ["KeyD", [1, 0, 0]],
      ["KeyW+KeyD", [Math.SQRT1_2, 0, -Math.SQRT1_2]],
      ["Space", [0, 1, 0]],
      ["None", [0, 0, 0]]
    ] as const) {
      const { held, actor, controls } = createControls({ speed: 10 });
      key.split("+").forEach((code) => held.add(code));
      controls.update();
      const { x, y, z } = actor.transform.local.position;

      assert.ok(new THREE.Vector3(x, y, z).distanceTo(new THREE.Vector3(...expected)) < 1e-6, key);
    }
  });

  test("should look around within its roll limits while the button is held", () => {
    const { held, actor, controls } = createControls({ rotationSpeed: 2, maxRollUp: 1 });
    held.add("middle");
    controls.update();
    const { x, y } = new THREE.Euler().setFromQuaternion(actor.node.object3D.quaternion, "YXZ");

    assert.ok(Math.abs(x - 1) < 1e-6 && Math.abs(y + 1) < 1e-6, `pitch ${x}, yaw ${y}`);
  });
});

describe("Components.CameraDefinition", () => {
  const definition = new CameraDefinition();

  function create(
    mode: Systems.SceneMode = "edit"
  ) {
    const { actor, world } = createCameraWorld();
    const component = definition.create(
      actor,
      definition.parse({ fov: 60, viewport: { x: 0.5 } }),
      createTestContext({}, {}, mode)
    );
    actor.awake();

    return { component, rendered: world.renderer.addRenderComponent.mock.callCount() };
  }

  test("renders in play mode and never in edit mode", () => {
    assert.strictEqual(create("play").rendered, 1);
    assert.strictEqual(create("edit").rendered, 0);
  });

  test("parses a partial viewport and patches the camera on apply", () => {
    const { component } = create();
    assert.deepEqual(
      component.viewport,
      new Systems.Viewport({ x: 0.5, y: 0, width: 1, height: 1 })
    );
    assert.strictEqual(component.settings.fov, 60);

    definition.apply(component, definition.parse({
      projectionMode: "orthographic",
      orthographicScale: 4
    }));
    assert.partialDeepStrictEqual(component.settings, {
      projectionMode: "orthographic",
      orthographicScale: 4,
      fov: 45
    });
    assert.strictEqual(component.viewport, null);
  });

  test("captures the settings it parses from a live camera", () => {
    const { component } = create();
    component.configure({ fov: 70, depth: 2, overlay: true });

    assert.deepEqual(definition.parse(definition.capture(component)), {
      projectionMode: "perspective",
      fov: 70,
      near: 0.1,
      far: 10000,
      orthographicScale: 1,
      viewport: { x: 0.5, y: 0, width: 1, height: 1 },
      depth: 2,
      cullingMask: LayerMask.ALL.bits,
      overlay: true
    });
  });

  test("parses a culling mask and falls back to every layer on a bad one", () => {
    for (const [cullingMask, expected] of [
      [0b101, 0b101],
      [-1, LayerMask.ALL.bits],
      [1.5, LayerMask.ALL.bits]
    ]) {
      assert.strictEqual(definition.parse({ cullingMask }).cullingMask, expected);
    }
  });

  test("owns cameras only", () => {
    const { component } = create();
    const { actor } = component;

    assert.strictEqual(definition.owns(component), true);
    assert.strictEqual(
      definition.owns(new ActorComponent({ actor, typeName: "Other" })),
      false
    );
  });
});
