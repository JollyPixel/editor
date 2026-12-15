// Import Third-party Dependencies
import {
  Actor,
  ActorComponent
} from "@jolly-pixel/ecs";
import type {} from "@jolly-pixel/backend.three";
import type * as THREE from "three";

// Import Internal Dependencies
import { ChunkCoord } from "../../terrain/grid/ChunkCoord.ts";
import type { TerrainReader } from "../../terrain/Terrain.ts";
import {
  TerrainView,
  type TerrainViewOptions
} from "../../view/TerrainView.ts";
import type { TextureCopier } from "../../view/textures/MaterialTextureStore.ts";

export interface TerrainRendererOptions extends TerrainViewOptions {
  terrain: TerrainReader;
  camera?: () => THREE.Camera | null;
  follow?: (chunk: ChunkCoord) => void;
}

export class TerrainRenderer extends ActorComponent {
  readonly view: TerrainView;

  #camera: () => THREE.Camera | null;
  #follow: (chunk: ChunkCoord) => void;

  constructor(
    actor: Actor<any>,
    options: TerrainRendererOptions
  ) {
    super({
      actor,
      typeName: "TerrainRenderer"
    });

    const {
      terrain,
      camera = () => [...actor.world.renderer.renderComponents]
        .sort((left, right) => left.depth - right.depth)
        .at(0)?.threeCamera ?? null,
      follow = () => undefined,
      requestFrame,
      ...viewOptions
    } = options;
    const renderer: TextureCopier = actor.world.renderer.source;
    this.#camera = camera;
    this.#follow = follow;
    this.view = new TerrainView(terrain, {
      textureCopier: renderer,
      ...viewOptions,
      requestFrame: () => {
        actor.world.invalidate();
        requestFrame?.();
      }
    });
  }

  awake(): void {
    this.actor.node.object3D.add(this.view.root);
  }

  update(): void {
    this.view.update(this.#camera());
    const { eye } = this.view;
    this.#follow(ChunkCoord.containing(eye.x, eye.z));
  }

  override destroy(): void {
    this.actor.node.object3D.remove(this.view.root);
    this.view.dispose();

    super.destroy();
  }
}
