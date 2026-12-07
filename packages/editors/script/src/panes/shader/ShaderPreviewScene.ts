// Import Third-party Dependencies
import { followCameraPreferences } from "@jolly-pixel/editor.host/viewport";
import {
  Systems,
  type Actor
} from "@jolly-pixel/ecs";
import {
  MESH_GEOMETRY_DEFAULTS,
  MeshRenderer,
  OrbitFlyCamera,
  type MeshGeometry,
  type Shader
} from "@jolly-pixel/backend.three";
import type { EditorContext } from "@jolly-pixel/editor.host";
import { Teardown } from "@jolly-pixel/utils";
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import type {
  PreviewGeometry,
  ShaderPreviewSetup
} from "./ShaderPreviewSetup.ts";

export interface ShaderPreviewSceneOptions {
  preferences: EditorContext["preferences"];
  setup: ShaderPreviewSetup;
}

export interface ShaderBuild {
  fragment: string;
  vertex: string;
}

interface PreviewShape {
  geometry: MeshGeometry;
  rotation: THREE.Euler;
}

// CONSTANTS
const kCameraPreset = {
  focusMode: "lock",
  position: { x: 1.8, y: 1.4, z: 2.4 },
  pitch: -0.45,
  yaw: 0.6,
  moveSpeed: 2,
  minMoveSpeed: 0.25,
  maxMoveSpeed: 10,
  minPivotDistance: 0.5,
  maxPivotDistance: 20,
  pivotNudgeStep: 0.25,
  pivotMarkerSize: 0.05
} as const;
const kStanding = new THREE.Euler();
const kPlaneShape: PreviewShape = {
  geometry: {
    ...MESH_GEOMETRY_DEFAULTS.plane,
    width: 6,
    height: 6
  },
  rotation: new THREE.Euler(-Math.PI / 2, 0, 0)
};

export class ShaderPreviewScene extends Systems.Scene {
  #preferences: EditorContext["preferences"];
  #teardown = new Teardown();
  #actor: Actor | null = null;
  #setup: ShaderPreviewSetup;
  #camera: OrbitFlyCamera | null = null;
  #renderer: MeshRenderer<unknown> | null = null;
  #shader: Shader | null = null;

  constructor(
    options: ShaderPreviewSceneOptions
  ) {
    super("shader-preview");
    this.#preferences = options.preferences;
    this.#setup = options.setup;
  }

  override awake(): void {
    const { world } = this;

    const environment = world.sceneManager.graph.createEnvironment(world);
    environment.apply(Systems.ENVIRONMENT_PRESETS.studio);

    this.#camera = world
      .createActor("preview-camera")
      .addComponentAndGet(OrbitFlyCamera, kCameraPreset);
    this.#scaleCamera(1);
    this.#actor = world.createActor("preview-mesh");
    this.#present();

    const teardown = this.#teardown;
    teardown.defer(() => environment.dispose());
    teardown.defer(followCameraPreferences(this.#camera, this.#preferences));
  }

  async build(
    shader: Shader
  ): Promise<ShaderBuild> {
    const camera = this.#camera;
    if (camera === null) {
      throw new Error("ShaderPreviewScene: the scene is not awake.");
    }

    const { world } = this;
    const probe = new THREE.Mesh(
      new THREE.SphereGeometry(),
      shader.createMaterial().material
    );
    try {
      const { fragmentShader, vertexShader } = await world.renderer.source
        .debug.getShaderAsync(world.sceneManager.graph.scene, camera.threeCamera, probe);

      return {
        fragment: fragmentShader,
        vertex: vertexShader
      };
    }
    finally {
      probe.geometry.dispose();
      probe.material.dispose();
    }
  }

  show(
    shader: Shader
  ): void {
    this.#shader = shader;
    this.#present();
  }

  get setup(): ShaderPreviewSetup {
    return this.#setup;
  }

  set setup(
    setup: ShaderPreviewSetup
  ) {
    const previous = this.#setup;
    this.#setup = setup;
    if (setup.geometry !== previous.geometry) {
      this.#renderer?.configure({
        geometry: previewShape(setup.geometry).geometry
      });
    }
    if (setup.size !== previous.size) {
      this.#scaleCamera(previous.size);
    }
    this.#place();
  }

  #scaleCamera(
    from: number
  ): void {
    const camera = this.#camera;
    if (camera === null) {
      return;
    }

    const { size } = this.#setup;
    camera.worldScale = size;
    camera.teleport({
      position: camera.camera.getWorldPosition(new THREE.Vector3()).multiplyScalar(size / from),
      quaternion: camera.camera.getWorldQuaternion(new THREE.Quaternion())
    });
  }

  #present(): void {
    if (this.#actor === null) {
      return;
    }

    this.#renderer?.destroy();
    this.#renderer = this.#actor.addComponentAndGet(MeshRenderer, {
      geometry: previewShape(this.#setup.geometry).geometry,
      shader: this.#shader
    });
    this.#place();
  }

  #place(): void {
    if (this.#actor === null) {
      return;
    }

    const { geometry, size } = this.#setup;
    const { local } = this.#actor.transform;
    local.eulerAngles = previewShape(geometry).rotation;
    local.scale = {
      x: size,
      y: size,
      z: size
    };
    this.world.invalidate();
  }

  override destroy(): void {
    this.#teardown.run();
    this.#renderer?.destroy();
    super.destroy();
  }
}

function previewShape(
  kind: PreviewGeometry
): PreviewShape {
  if (kind === "plane") {
    return kPlaneShape;
  }

  return {
    geometry: MESH_GEOMETRY_DEFAULTS[kind],
    rotation: kStanding
  };
}
