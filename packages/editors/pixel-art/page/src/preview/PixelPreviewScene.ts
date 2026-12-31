// Import Third-party Dependencies
import { Systems } from "@jolly-pixel/ecs";
import { CameraComponent, OrbitFlyControls } from "@jolly-pixel/backend.three";
import * as THREE from "three";
import type { PixelArtCanvas } from "@jolly-pixel/pixel-draw.renderer";
import type { ResolvedThemeMode } from "@jolly-pixel/ui";
import { PixelCanvasTexture } from "@jolly-pixel/asset.pixel-art/runtime";

// Import Internal Dependencies
import {
  RegionPreviewBehavior,
  type RegionPreviewStyle
} from "./RegionPreviewBehavior.ts";
import { RegionPreviewGallery } from "./RegionPreviewGallery.ts";
import { RegionPreviewPicker } from "./RegionPreviewPicker.ts";

// CONSTANTS
const kSceneAppearances = {
  light: {
    backgroundColor: "#eef3f7",
    borderColor: "#101820"
  },
  dark: {
    backgroundColor: "#161a1d",
    borderColor: "#f2f5f7"
  }
} as const satisfies Record<ResolvedThemeMode, PixelPreviewSceneAppearance>;

export interface PixelPreviewSceneAppearance {
  backgroundColor: THREE.ColorRepresentation;
  borderColor: THREE.ColorRepresentation;
}

export interface PixelPreviewSceneOptions {
  canvasManager: PixelArtCanvas;
  rotating: boolean;
}

interface CanvasBinding {
  texture: PixelCanvasTexture;
  gallery: RegionPreviewGallery;
  picker: RegionPreviewPicker;
}

export class PixelPreviewScene extends Systems.Scene {
  #canvasManager: PixelArtCanvas;
  #camera: THREE.Camera | null = null;
  #binding: CanvasBinding | null = null;
  readonly #style: RegionPreviewStyle;
  readonly #ready = Promise.withResolvers<void>();

  constructor(
    options: PixelPreviewSceneOptions
  ) {
    super("pixel-preview");

    this.#canvasManager = options.canvasManager;
    this.#style = {
      rotating: options.rotating,
      normalMap: null,
      borderColor: new THREE.Color(kSceneAppearances.light.borderColor)
    };
  }

  get ready(): Promise<void> {
    return this.#ready.promise;
  }

  get meshCount(): number {
    return this.meshes.length;
  }

  get meshes(): THREE.Object3D[] {
    return this.#binding?.gallery.meshes ?? [];
  }

  override awake(): void {
    const scene = this.world.sceneManager.graph.scene;
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(3, 4, 5);
    scene.add(
      new THREE.HemisphereLight(0xffffff, 0x76848c, 1.8),
      sun
    );

    const flyControls = this.world.createActor("camera")
      .addComponent(CameraComponent, { fov: 45, far: 2000 })
      .addComponentAndGet(OrbitFlyControls, {
        focusMode: "lock",
        position: { x: 0, y: 0, z: 8 },
        pitch: 0,
        showPivotMarker: false,
        minPivotDistance: 3,
        maxPivotDistance: 30
      });
    flyControls.enterOrbitFocus({ x: 0, y: 0, z: 0 });

    this.#camera = flyControls.camera.threeCamera;
    this.#binding = this.#bind(this.#camera);
    this.#ready.resolve();
  }

  attachCanvas(
    canvasManager: PixelArtCanvas
  ): void {
    if (canvasManager === this.#canvasManager) {
      return;
    }

    this.#canvasManager = canvasManager;
    if (this.#camera !== null) {
      this.#unbind();
      this.#binding = this.#bind(this.#camera);
    }
  }

  applyAppearance(
    theme: ResolvedThemeMode
  ): void {
    const appearance = kSceneAppearances[theme];
    this.world.sceneManager.graph.scene.background = new THREE.Color(
      appearance.backgroundColor
    );
    this.#style.borderColor.set(appearance.borderColor);
  }

  get rotating(): boolean {
    return this.#style.rotating;
  }

  set rotating(
    rotating: boolean
  ) {
    this.#style.rotating = rotating;
  }

  override destroy(): void {
    this.#unbind();
  }

  #bind(
    camera: THREE.Camera
  ): CanvasBinding {
    const canvasManager = this.#canvasManager;
    const texture = new PixelCanvasTexture(canvasManager);
    this.#style.normalMap = texture.normalTexture();
    const gallery = new RegionPreviewGallery({
      canvasManager,
      createPreview: (region, textureSize) => this.world
        .createActor(`uv-preview-${region.id}`)
        .addComponentAndGet(RegionPreviewBehavior, {
          canvasTexture: texture.texture,
          region,
          textureSize,
          style: this.#style
        })
    });
    texture.on("resized", () => gallery.refreshTextureSize());
    texture.on("normal-map-toggled", () => {
      this.#style.normalMap = texture.normalTexture();
    });

    const picker = new RegionPreviewPicker({
      uv: canvasManager.uv,
      camera,
      canvas: this.world.renderer.canvas,
      getMeshes: () => gallery.meshes
    });

    return {
      texture,
      gallery,
      picker
    };
  }

  #unbind(): void {
    if (this.#binding === null) {
      return;
    }

    this.#binding.picker.dispose();
    this.#binding.gallery.dispose();
    this.#binding.texture.dispose();
    this.#binding = null;
    this.#style.normalMap = null;
  }
}
