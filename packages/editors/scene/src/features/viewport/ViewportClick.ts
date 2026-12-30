// Import Third-party Dependencies
import * as THREE from "three";
import {
  ActorComponent,
  InputCombination,
  type Actor
} from "@jolly-pixel/ecs";
import type { SceneTreeReader } from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import type { ViewportFlyControls } from "./ViewportFlyControls.ts";
import type {
  ActorAnchor,
  AnchorPicks
} from "../../state/AnchorPicks.ts";
import type { SelectionStore } from "../../state/SelectionStore.ts";
import type { ActorMover } from "./ActorMover.ts";
import {
  actorRaycaster,
  castActor,
  pivotPoint,
  type ActorResolver
} from "./actorHit.ts";

// CONSTANTS
const kClickTravel = 4;

export interface ViewportTool {
  readonly busy: boolean;
}

export interface AnchorResolver {
  pick(ray: THREE.Ray): ActorAnchor | null;
}

export interface PointPicker {
  pick(ray: THREE.Ray): boolean;
}

export interface ViewportClickOptions {
  flyControls: Pick<ViewportFlyControls, "camera" | "enterOrbitFocus">;
  targets: ActorResolver;
  locks: Pick<SceneTreeReader, "isLocked">;
  points: PointPicker;
  anchors: AnchorResolver;
  anchorPicks: AnchorPicks;
  selection: SelectionStore;
  mover: Pick<ActorMover, "dragging" | "begin" | "move" | "end" | "cancel">;
  tools: readonly ViewportTool[];
}

interface Press {
  at: THREE.Vector2;
  grab: THREE.Ray | null;
}

export class ViewportClick extends ActorComponent {
  #options: ViewportClickOptions;
  #raycaster = actorRaycaster();
  #pointer = new THREE.Vector2();
  #press: Press | null = null;
  #selectable: ActorResolver;

  constructor(
    actor: Actor,
    options: ViewportClickOptions
  ) {
    super({
      actor,
      typeName: "ViewportClick"
    });
    this.#options = options;
    this.#selectable = {
      findActorId: (object) => {
        const id = options.targets.findActorId(object);

        return id === null || options.locks.isLocked(id) ? null : id;
      }
    };
    this.#raycaster.params.Line.threshold = 0.05;
  }

  update(): void {
    const { mouse } = this.actor.world.input;
    if (this.#options.mover.dragging) {
      this.#drag();

      return;
    }
    if (mouse.wasJustPressed("left")) {
      const busy = this.#options.tools.some((tool) => tool.busy);
      this.#press = busy ? null : this.#pressed();
    }

    const press = this.#press;
    if (press === null) {
      return;
    }
    if (press.at.distanceTo(mouse.positionTo(this.#pointer)) > kClickTravel) {
      this.#travel(press);
    }
    else if (mouse.wasJustReleased("left")) {
      this.#press = null;
      this.#click();
    }
  }

  #pressed(): Press {
    const { input } = this.actor.world;

    return {
      at: input.mouse.positionTo(new THREE.Vector2()),
      grab: InputCombination.Alt.evaluate(input) ?
        null :
        this.#aim().ray.clone()
    };
  }

  #travel(
    press: Press
  ): void {
    const { input } = this.actor.world;
    if (!input.mouse.isDown("left")) {
      this.#press = null;

      return;
    }

    const grab = press.grab;
    press.grab = null;
    if (grab === null) {
      return;
    }

    this.#raycaster.ray.copy(grab);
    const isLifting = InputCombination.Control.evaluate(input) ||
      InputCombination.Meta.evaluate(input);
    const plane = isLifting ? "vertical" : "ground";
    if (this.#options.mover.begin(this.#raycaster, plane)) {
      this.#press = null;
      this.#drag();
    }
  }

  #click(): void {
    const { input } = this.actor.world;
    const { flyControls, targets, selection } = this.#options;
    const scene = this.actor.world.sceneManager.graph.scene;
    const aimed = this.#aim();
    if (InputCombination.Alt.evaluate(input)) {
      flyControls.enterOrbitFocus(pivotPoint(aimed, scene, targets));

      return;
    }

    if (this.#options.points.pick(aimed.ray)) {
      return;
    }

    const anchor = this.#options.anchors.pick(aimed.ray);
    if (anchor !== null) {
      this.#options.anchorPicks.emit("pick", anchor);

      return;
    }

    const id = castActor(aimed, scene, this.#selectable)?.id ?? null;
    if (!InputCombination.Control.evaluate(input)) {
      selection.select(id === null ? [] : [id]);
    }
    else if (id !== null) {
      selection.toggle(id);
    }
  }

  #drag(): void {
    const { input } = this.actor.world;
    const { mover } = this.#options;
    if (input.keyboard.wasJustPressed("Escape")) {
      mover.cancel();
    }
    else if (input.mouse.isDown("left")) {
      mover.move(this.#aim(), {
        rest: InputCombination.Shift.evaluate(input),
        free: InputCombination.Alt.evaluate(input)
      });
    }
    else {
      mover.end();
    }
  }

  #aim(): THREE.Raycaster {
    const { mouse } = this.actor.world.input;
    this.#raycaster.setFromCamera(
      mouse.viewportPositionTo(this.#pointer),
      this.#options.flyControls.camera.threeCamera
    );

    return this.#raycaster;
  }
}
