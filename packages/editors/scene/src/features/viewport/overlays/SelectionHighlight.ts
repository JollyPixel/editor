// Import Third-party Dependencies
import type * as THREE from "three/webgpu";
import {
  ActorComponent,
  type Actor
} from "@jolly-pixel/ecs";
import type { Preferences } from "@jolly-pixel/preferences";
import {
  GIZMO_SELECTED_COLOR,
  MeshHighlight,
  PeerHighlights,
  SilhouetteRenderer,
  createListedColorAllocator
} from "@jolly-pixel/three";

// Import Internal Dependencies
import { SCENE_PREFERENCES } from "../../../preferences.ts";
import type { SceneBinding } from "../../../scene/SceneBinding.ts";
import type { PresenceStore } from "../../../state/PresenceStore.ts";
import type { SelectionStore } from "../../../state/SelectionStore.ts";
import type { SceneHelpers } from "./SceneHelpers.ts";

export interface SelectionHighlightOptions {
  renderer: THREE.WebGPURenderer;
  camera: THREE.Camera;
  binding: Pick<SceneBinding, "actor" | "subscribe">;
  helpers: Pick<SceneHelpers, "showsComponent">;
  selection: SelectionStore;
  presence: PresenceStore;
  preferences: Preferences;
}

export class SelectionHighlight extends ActorComponent {
  #options: SelectionHighlightOptions;
  #highlight: MeshHighlight;
  #screenSpace = false;
  #covered: string | null = null;

  #sync = (): void => {
    const { selection, presence, preferences } = this.#options;
    const { bounds, highlights, xray } = preferences.values(SCENE_PREFERENCES);
    const highlight = this.#highlight;
    this.#covered = this.#coveredActor();
    const local = highlights ? selection.ids.filter((id) => id !== this.#covered) : [];
    const targets = this.#wantedTargets(local);
    if (highlight.appearance.xray !== xray) {
      highlight.configure({ xray });
    }
    this.#screenSpace = !bounds && targets.size > 0;
    highlight.replaceTargets(targets, {
      technique: bounds ? "boundingBox" : "silhouette"
    });

    const [primary = null, ...others] = local.filter((id) => targets.has(id));
    highlight.select(primary);
    highlight.emphasize(others);
    highlight.peers.replace("selection", Array.from(
      presence.selections,
      ([peer, id]) => [peer.clientId, id] as const
    ));
    this.actor.world.invalidate();
  };

  constructor(
    actor: Actor,
    options: SelectionHighlightOptions
  ) {
    super({
      actor,
      typeName: "SelectionHighlight"
    });
    this.#options = options;

    const { binding, selection, presence, preferences } = options;
    this.#highlight = new MeshHighlight({
      renderer: options.renderer,
      scene: actor.world.sceneManager.graph.scene,
      camera: options.camera,
      rendererFactory: (context) => new SilhouetteRenderer(context),
      chips: true,
      appearance: {
        xray: preferences.values(SCENE_PREFERENCES).xray,
        selected: { color: GIZMO_SELECTED_COLOR },
        hovered: {
          color: GIZMO_SELECTED_COLOR,
          opacity: 0.55
        }
      },
      peers: new PeerHighlights({
        colorAllocator: createListedColorAllocator(() => presence.peers)
      })
    });
    const subscriptions = [
      selection.subscribe("change", this.#sync),
      presence.subscribe("selectionsChange", this.#sync),
      binding.subscribe("actorsChange", this.#sync),
      preferences.watch(SCENE_PREFERENCES, this.#sync)
    ];
    this.addTeardown(() => {
      for (const unsubscribe of subscriptions) {
        unsubscribe();
      }
      this.#highlight.dispose();
    });
    this.#sync();
  }

  get visible(): boolean {
    return this.#highlight.visible;
  }

  set visible(
    visible: boolean
  ) {
    this.#highlight.visible = visible;
  }

  update(): void {
    if (this.#covered !== this.#coveredActor()) {
      this.#sync();
    }
    this.#highlight.update();
    if (!this.#screenSpace) {
      this.#highlight.render();
    }
  }

  drawSilhouettes(): void {
    if (this.#screenSpace && this.visible) {
      this.actor.world.sceneManager.graph.batches.showSources();
      this.#highlight.render();
    }
  }

  #coveredActor(): string | null {
    const { selection, helpers } = this.#options;
    const { focused } = selection;

    return focused !== null && helpers.showsComponent(focused.componentId) ?
      focused.ownerId :
      null;
  }

  #wantedTargets(
    local: Iterable<string>
  ): Map<string, THREE.Object3D> {
    const { binding, presence } = this.#options;
    const targets = new Map<string, THREE.Object3D>();
    for (const id of [...local, ...presence.selections.keys()]) {
      const actor = binding.actor(id);
      if (actor !== null) {
        targets.set(id, actor.node.object3D);
      }
    }

    return targets;
  }
}
