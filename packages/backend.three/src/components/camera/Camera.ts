// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  ActorComponent,
  LayerMask,
  type Actor,
  Systems
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import type { ThreeRenderComponent } from "../../rendering/ThreeRenderComponent.ts";
import type {
  PostProcessing
} from "../../rendering/compositing/PostProcessing.ts";
import {
  type CameraProjection,
  type CameraProjectionMode,
  createCameraProjection
} from "./CameraProjection.ts";

declare module "@jolly-pixel/ecs" {
  interface ComponentTypes {
    Camera: CameraComponent<any>;
  }
}

export interface CameraOptions {
  projectionMode?: CameraProjectionMode;
  /**
   * Perspective FOV in degrees.
   * @default 45
   */
  fov?: number;
  /**
   * Near clipping plane.
   * @default 0.1
   */
  near?: number;
  /**
   * Far clipping plane.
   * @default 10000
   */
  far?: number;
  /**
   * Ortho mode half-height in world units.
   * @default 1
   */
  orthographicScale?: number;
  /**
   * Normalized viewport rect. null = full canvas.
   * @default null
   */
  viewport?: Systems.RenderViewport | null;
  /**
   * Render depth/order. Lower = rendered first.
   * @default 0
   */
  depth?: number;
  /**
   * Layers the camera draws, as a `LayerMask` or its bits.
   * @default LayerMask.ALL
   */
  cullingMask?: LayerMask | number;
  /**
   * Draws over the earlier cameras, as a HUD does, without the scene
   * background and without the scene's post-processing.
   * @default false
   */
  overlay?: boolean;
  /**
   * Whether to automatically add a THREE.AudioListener to the camera for 3D audio.
   * @default false
   */
  addAudioListener?: boolean;
  /**
   * Builds the output node the camera renders through.
   * @default null
   */
  postProcessing?: PostProcessing | null;
  /**
   * Registers the camera with the renderer. A camera that does not render
   * keeps its projection settings without drawing the scene.
   * @default true
   */
  render?: boolean;
}

export type CameraSettings = Pick<
  CameraOptions,
  | "projectionMode"
  | "fov"
  | "near"
  | "far"
  | "orthographicScale"
  | "viewport"
  | "depth"
  | "cullingMask"
  | "overlay"
>;

export type ResolvedCameraSettings = Required<
  Omit<CameraSettings, "viewport" | "cullingMask">
> & {
  viewport: Systems.Viewport | null;
  cullingMask: LayerMask;
};

export const CAMERA_DEFAULTS = {
  projectionMode: "perspective",
  fov: 45,
  near: 0.1,
  far: 10000,
  orthographicScale: 1,
  viewport: null,
  depth: 0,
  cullingMask: LayerMask.ALL,
  overlay: false,
  addAudioListener: false,
  postProcessing: null,
  render: true
} as const satisfies Required<CameraOptions>;

export class CameraComponent<
  TContext = Systems.WorldDefaultContext
> extends ActorComponent<TContext> implements ThreeRenderComponent {
  postProcessing: PostProcessing | null;

  #settings: ResolvedCameraSettings;
  #projection: CameraProjection;
  #render: boolean;
  #canvas = Systems.CanvasDimensions.empty;

  #worldPosition = new THREE.Vector3();
  #worldQuaternion = new THREE.Quaternion();
  #worldScale = new THREE.Vector3();

  constructor(
    actor: Actor<TContext>,
    options: CameraOptions = {}
  ) {
    super({
      actor,
      typeName: "Camera"
    });

    const {
      addAudioListener = CAMERA_DEFAULTS.addAudioListener,
      postProcessing = CAMERA_DEFAULTS.postProcessing,
      render = CAMERA_DEFAULTS.render
    } = options;

    this.#settings = resolveSettings(CAMERA_DEFAULTS, options);
    this.postProcessing = postProcessing;
    this.#render = render;

    this.#projection = createCameraProjection(this.#settings.projectionMode);
    this.#writeProjection();
    this.#writeCullingMask();
    if (addAudioListener) {
      this.threeCamera.add(actor.world.audio.listener);
    }
  }

  get threeCamera(): THREE.PerspectiveCamera | THREE.OrthographicCamera {
    return this.#projection.camera;
  }

  get label(): string {
    return `${this.actor.name} (${this.threeCamera.type})`;
  }

  get projection(): CameraProjection {
    return this.#projection;
  }

  get settings(): Readonly<ResolvedCameraSettings> {
    return this.#settings;
  }

  get depth(): number {
    return this.#settings.depth;
  }

  get viewport(): Systems.Viewport | null {
    return this.#settings.viewport;
  }

  get cullingMask(): LayerMask {
    return this.#settings.cullingMask;
  }

  get overlay(): boolean {
    return this.#settings.overlay;
  }

  awake(): void {
    if (!this.#render) {
      return;
    }

    const { renderer } = this.actor.world;
    renderer.addRenderComponent(this);
    this.addTeardown(() => renderer.removeRenderComponent(this));
  }

  prepareRender(
    canvas: Systems.CanvasDimensions
  ): void {
    const camera = this.threeCamera;

    camera.matrixWorld.fromArray(this.actor.transform.global.matrix);
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();

    camera.matrixWorld.decompose(
      this.#worldPosition,
      this.#worldQuaternion,
      this.#worldScale
    );
    camera.position.copy(this.#worldPosition);
    camera.quaternion.copy(this.#worldQuaternion);
    camera.scale.copy(this.#worldScale);

    for (const child of camera.children) {
      child.updateMatrixWorld(true);
    }

    if (!canvas.equals(this.#canvas)) {
      this.#canvas = canvas;
      this.#writeProjection();
    }
  }

  configure(
    settings: CameraSettings
  ): this {
    const previous = this.#settings;
    this.#settings = resolveSettings(previous, settings);

    if (this.#settings.projectionMode !== previous.projectionMode) {
      this.#switchProjection();
    }
    this.#writeProjection();
    this.#writeCullingMask();

    return this;
  }

  #writeProjection(): void {
    const { viewport } = this.#settings;
    const aspect = this.#canvas.isEmpty ?
      1 :
      (viewport ?? Systems.Viewport.full).aspect(this.#canvas);

    this.#projection.write(this.#settings, aspect);
  }

  #writeCullingMask(): void {
    this.threeCamera.layers.mask = this.#settings.cullingMask.bits | 0;
  }

  #switchProjection(): void {
    const previous = this.threeCamera;
    this.#projection = createCameraProjection(this.#settings.projectionMode);

    if (previous.children.length > 0) {
      this.threeCamera.add(...previous.children);
    }
  }
}

function resolveSettings(
  current: Readonly<ResolvedCameraSettings>,
  settings: CameraSettings
): ResolvedCameraSettings {
  const {
    projectionMode = current.projectionMode,
    fov = current.fov,
    near = current.near,
    far = current.far,
    orthographicScale = current.orthographicScale,
    viewport = current.viewport,
    depth = current.depth,
    cullingMask = current.cullingMask,
    overlay = current.overlay
  } = settings;

  return {
    projectionMode,
    fov,
    near,
    far,
    orthographicScale,
    viewport: viewport === null || viewport instanceof Systems.Viewport ?
      viewport :
      new Systems.Viewport(viewport),
    depth,
    cullingMask: cullingMask instanceof LayerMask ? cullingMask : new LayerMask(cullingMask),
    overlay
  };
}
