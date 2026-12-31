// Import Third-party Dependencies
import {
  EDITOR_LENS,
  followCameraPreferences
} from "@jolly-pixel/editor.host/viewport";
import {
  Systems,
  type Actor
} from "@jolly-pixel/ecs";
import {
  MESH_GEOMETRY_DEFAULTS,
  MeshRenderer,
  CameraComponent,
  OrbitFlyControls,
  type MeshGeometry,
  type Shader
} from "@jolly-pixel/backend.three";
import type { EditorContext } from "@jolly-pixel/editor.host";
import { Teardown } from "@jolly-pixel/utils";
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import type { ShaderPreviewSetup } from "./ShaderPreviewSetup.ts";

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
const kHorizontal = new THREE.Euler(-Math.PI / 2, 0, 0);

export class ShaderPreviewScene extends Systems.Scene {
  #preferences: EditorContext["preferences"];
  #teardown = new Teardown();
  #actor: Actor | null = null;
  #setup: ShaderPreviewSetup;
  #flyControls: OrbitFlyControls | null = null;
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

    this.#flyControls = world
      .createActor("preview-camera")
      .addComponent(CameraComponent, EDITOR_LENS)
      .addComponentAndGet(OrbitFlyControls, kCameraPreset);
    this.#scaleCamera(1);
    this.#actor = world.createActor("preview-mesh");
    this.#present();

    const teardown = this.#teardown;
    teardown.defer(() => environment.dispose());
    teardown.defer(followCameraPreferences(this.#flyControls, this.#preferences));
  }

  async build(
    shader: Shader
  ): Promise<ShaderBuild> {
    const flyControls = this.#flyControls;
    if (flyControls === null) {
      throw new Error("ShaderPreviewScene: the scene is not awake.");
    }

    const { world } = this;
    const probe = new THREE.Mesh(
      new THREE.SphereGeometry(),
      shader.createMaterial().material
    );
    try {
      const { fragmentShader, vertexShader } = await world.renderer.source
        .debug.getShaderAsync(world.sceneManager.graph.scene, flyControls.camera.threeCamera, probe);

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
    if (setup.geometry !== previous.geometry || setup.geometry === "plane") {
      this.#renderer?.configure({
        geometry: previewShape(setup).geometry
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
    const flyControls = this.#flyControls;
    if (flyControls === null) {
      return;
    }

    flyControls.worldScale = this.#setup.size;
    flyControls.teleport(this.#setup.cameraPose(flyControls.actor.transform, from));
  }

  #present(): void {
    if (this.#actor === null) {
      return;
    }

    if (this.#renderer !== null) {
      this.#actor.removeComponent(this.#renderer);
    }
    this.#renderer = this.#actor.addComponentAndGet(MeshRenderer, {
      geometry: previewShape(this.#setup).geometry,
      shader: this.#shader
    });
    this.#place();
  }

  #place(): void {
    if (this.#actor === null) {
      return;
    }

    const { size } = this.#setup;
    const { local } = this.#actor.transform;
    local.eulerAngles = previewShape(this.#setup).rotation;
    local.scale = {
      x: size,
      y: size,
      z: size
    };
    this.world.invalidate();
  }

  override destroy(): void {
    this.#teardown.run();
    super.destroy();
  }
}

function previewShape(
  setup: ShaderPreviewSetup
): PreviewShape {
  const { geometry: kind, plane } = setup;
  if (kind === "plane") {
    return {
      geometry: {
        ...MESH_GEOMETRY_DEFAULTS.plane,
        width: 6,
        height: 6,
        widthSegments: plane.widthSegments,
        heightSegments: plane.heightSegments
      },
      rotation: plane.upright ? kStanding : kHorizontal
    };
  }

  return {
    geometry: MESH_GEOMETRY_DEFAULTS[kind],
    rotation: kStanding
  };
}
