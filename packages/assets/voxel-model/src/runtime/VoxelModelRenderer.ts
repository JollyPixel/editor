// Import Third-party Dependencies
import {
  Actor,
  ActorComponent
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import type { VoxelModelView } from "./VoxelModelSource.ts";

export interface VoxelModelRendererOptions {
  view: VoxelModelView;
}

export class VoxelModelRenderer extends ActorComponent {
  readonly view: VoxelModelView;

  constructor(
    actor: Actor<any>,
    options: VoxelModelRendererOptions
  ) {
    super({
      actor,
      typeName: "VoxelModelRenderer"
    });

    this.view = options.view;
    this.addTeardown(() => this.view.dispose());
  }

  awake(): void {
    this.actor.node.object3D.add(this.view.root);
  }
}
