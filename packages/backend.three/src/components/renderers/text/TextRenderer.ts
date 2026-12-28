// Import Third-party Dependencies
import type { AssetReference } from "@jolly-pixel/asset";
import * as THREE from "three/webgpu";
import { TextGeometry } from "three/addons/geometries/TextGeometry.js";
import {
  ActorComponent,
  type Actor,
  type Systems
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import type { Font } from "../../../assets/loaders/FontAssetLoader.ts";
import {
  mergeDefined,
  sameFields
} from "../../../utils/mergeDefined.ts";
import {
  MESH_SURFACE_DEFAULTS,
  type MeshSurfaceOptions,
  type MeshSurfaceSettings
} from "../mesh/MeshSurface.ts";
import { SurfaceMesh } from "../mesh/SurfaceMesh.ts";
import {
  ownedResource,
  type ResourceLease
} from "../../../rendering/resources/SharedResources.ts";

declare module "@jolly-pixel/ecs" {
  interface ComponentTypes {
    TextRenderer: TextRenderer<any>;
  }
}

export type TextAlign = "left" | "center" | "right";

export interface TextShapeOptions {
  /**
   * Line breaks (`\n`) start a new line.
   * @default ""
   */
  text?: string;
  /**
   * Height of a capital letter, in world units.
   * @default 1
   */
  size?: number;
  /**
   * Extrusion along the local Z axis, in world units.
   * @default 0.2
   */
  depth?: number;
  /**
   * @default 12
   */
  curveSegments?: number;
  /**
   * @default false
   */
  bevel?: boolean;
  /**
   * @default 0.05
   */
  bevelThickness?: number;
  /**
   * @default 0.02
   */
  bevelSize?: number;
  /**
   * Horizontal placement of the text around the actor origin.
   * @default "center"
   */
  align?: TextAlign;
}

export type TextFontSource =
  | {
    /**
     * Font resolved from the world's asset coordinator when the actor awakes.
     */
    asset: AssetReference<Font>;
    font?: never;
  }
  | {
    /**
     * Draws nothing while `null`.
     * @default null
     */
    font?: Font | null;
    asset?: never;
  };

export type TextRendererOptions =
  & TextShapeOptions
  & MeshSurfaceOptions
  & TextFontSource;

export type TextShape = Required<TextShapeOptions>;

export type TextSettings = TextShape & MeshSurfaceSettings;

type TextSettingsOptions = TextShapeOptions & MeshSurfaceOptions;

// CONSTANTS
const kShapeDefaults = {
  text: "",
  size: 1,
  depth: 0.2,
  curveSegments: 12,
  bevel: false,
  bevelThickness: 0.05,
  bevelSize: 0.02,
  align: "center"
} as const satisfies TextShape;
const kShapeKeys = Object.keys(kShapeDefaults) as (keyof TextShape)[];

export const TEXT_RENDERER_DEFAULTS = {
  ...MESH_SURFACE_DEFAULTS,
  ...kShapeDefaults
} as const satisfies TextSettings;

export class TextRenderer<
  TContext = Systems.WorldDefaultContext
> extends ActorComponent<TContext> {
  #asset: AssetReference<Font> | null;
  #font: Font | null;
  #settings: TextSettings;
  #surface: SurfaceMesh<THREE.MeshStandardMaterial>;

  constructor(
    actor: Actor<TContext>,
    options: TextRendererOptions = {}
  ) {
    super({
      actor,
      typeName: "TextRenderer"
    });

    const { asset = null, font = null, ...settings } = options;
    this.#asset = asset;
    this.#font = font;
    this.#settings = mergeSettings(TEXT_RENDERER_DEFAULTS, settings);
    this.#surface = SurfaceMesh.standard(
      actor.node.object3D,
      this.#createGeometry(),
      this.#settings,
      actor.world.sceneManager.graph.meshResources
    );
    this.addTeardown(() => this.#surface.dispose());
  }

  awake(): void {
    if (this.#asset !== null) {
      this.font = this.resolveAsset(this.#asset);
    }
  }

  get threeMesh(): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
    return this.#surface.mesh;
  }

  get settings(): Readonly<TextSettings> {
    return this.#settings;
  }

  get font(): Font | null {
    return this.#font;
  }

  set font(
    font: Font | null
  ) {
    if (font !== this.#font) {
      this.#font = font;
      this.#surface.replaceGeometry(this.#createGeometry());
    }
  }

  configure(
    options: TextSettingsOptions
  ): this {
    const previous = this.#settings;
    this.#settings = mergeSettings(previous, options);

    if (!sameFields<TextShape>(this.#settings, previous, kShapeKeys)) {
      this.#surface.replaceGeometry(this.#createGeometry());
    }
    this.#surface.configure(this.#settings);

    return this;
  }

  #createGeometry(): ResourceLease<THREE.BufferGeometry> {
    const settings = this.#settings;
    if (this.#font === null || settings.text.trim() === "") {
      return ownedResource(new THREE.BufferGeometry());
    }

    const geometry = new TextGeometry(settings.text, {
      font: this.#font,
      size: settings.size,
      depth: settings.depth,
      curveSegments: settings.curveSegments,
      bevelEnabled: settings.bevel,
      bevelThickness: settings.bevelThickness,
      bevelSize: settings.bevelSize
    });
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    if (box === null) {
      throw new Error("TextRenderer: the text geometry has no bounding box.");
    }
    const { min, max } = box;
    geometry.translate(
      alignOffset(settings.align, min.x, max.x),
      0,
      -(min.z + max.z) / 2
    );

    return ownedResource(geometry);
  }
}

function alignOffset(
  align: TextAlign,
  minX: number,
  maxX: number
): number {
  switch (align) {
    case "left":
      return -minX;
    case "center":
      return -(minX + maxX) / 2;
    case "right":
      return -maxX;
  }
}

function mergeSettings(
  settings: TextSettings,
  options: TextSettingsOptions
): TextSettings {
  const { material = {}, ...rest } = options;

  return {
    ...mergeDefined(settings, rest),
    material: mergeDefined(settings.material, material)
  };
}
