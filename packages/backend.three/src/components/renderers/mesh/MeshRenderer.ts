// Import Third-party Dependencies
import type * as THREE from "three/webgpu";
import {
  ActorComponent,
  type Actor,
  type Systems
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import type {
  Shader,
  ShaderUniformValues
} from "../../../assets/Shader.ts";
import { sameFields } from "../../../utils/mergeDefined.ts";
import {
  type MeshGeometry,
  MESH_GEOMETRY_DEFAULTS
} from "./MeshGeometry.ts";
import { Shading } from "../shading/Shading.ts";
import type { MeshResources } from "./MeshResources.ts";
import {
  mergeMeshSurface,
  MESH_SURFACE_DEFAULTS,
  type MeshSurfaceOptions,
  type MeshSurfaceSettings
} from "./MeshSurface.ts";
import { SurfaceMesh } from "./SurfaceMesh.ts";

declare module "@jolly-pixel/ecs" {
  interface ComponentTypes {
    MeshRenderer: MeshRenderer<any>;
  }
}

export interface MeshRendererOptions extends MeshSurfaceOptions {
  /**
   * @default a 1x1x1 box
   */
  geometry?: MeshGeometry;
}

export interface MeshRendererCreateOptions extends MeshRendererOptions {
  /**
   * Builds the material the mesh renders with. The mesh then ignores the
   * material settings.
   * @default null
   */
  shader?: Shader | null;
  /**
   * Values passed to the shader; a missing uniform keeps its declared default.
   * @default {}
   */
  uniforms?: ShaderUniformValues;
  fields?: Systems.ScalarFieldReader;
}

export interface MeshSettings extends MeshSurfaceSettings {
  geometry: MeshGeometry;
}

// CONSTANTS
export const MESH_RENDERER_DEFAULTS = {
  ...MESH_SURFACE_DEFAULTS,
  geometry: MESH_GEOMETRY_DEFAULTS.box
} as const satisfies MeshSettings;

export class MeshRenderer<
  TContext = Systems.WorldDefaultContext
> extends ActorComponent<TContext> {
  #settings: MeshSettings;
  #resources: MeshResources;
  #surface: SurfaceMesh;
  #shading: Shading | null;

  constructor(
    actor: Actor<TContext>,
    options: MeshRendererCreateOptions = {}
  ) {
    super({
      actor,
      typeName: "MeshRenderer"
    });

    this.#settings = {
      ...mergeMeshSurface(MESH_RENDERER_DEFAULTS, options),
      geometry: options.geometry ?? MESH_RENDERER_DEFAULTS.geometry
    };
    this.#resources = actor.world.sceneManager.graph.meshResources;
    const geometry = this.#resources.geometry(this.#settings.geometry);
    const { shader = null, uniforms, fields } = options;
    this.#shading = shader === null ? null : new Shading(actor, {
      shader,
      uniforms,
      fields
    });
    this.#surface = this.#shading === null ?
      SurfaceMesh.standard(actor.node.object3D, geometry, this.#settings, this.#resources) :
      SurfaceMesh.shaded(
        actor.node.object3D,
        geometry,
        this.#settings,
        this.#shading.material
      );
    this.#shading?.followFields(this.#surface.mesh);
    this.addTeardown(() => {
      this.#surface.dispose();
      this.#shading?.dispose();
    });
  }

  get threeMesh(): THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
    return this.#surface.mesh;
  }

  get shader(): Shader | null {
    return this.#shading?.shader ?? null;
  }

  get uniforms(): ShaderUniformValues {
    return this.#shading?.uniforms ?? {};
  }

  get geometry(): MeshGeometry {
    return this.#settings.geometry;
  }

  get settings(): Readonly<MeshSettings> {
    return this.#settings;
  }

  configure(
    options: MeshRendererOptions
  ): this {
    const previous = this.#settings;
    this.#settings = {
      ...mergeMeshSurface(previous, options),
      geometry: options.geometry ?? previous.geometry
    };

    if (!sameFields(this.#settings.geometry, previous.geometry)) {
      this.#surface.replaceGeometry(this.#resources.geometry(this.#settings.geometry));
    }
    this.#surface.configure(this.#settings);

    return this;
  }

  assignUniforms(
    values: ShaderUniformValues
  ): this {
    this.#shading?.assign(values);

    return this;
  }
}
