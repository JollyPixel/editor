// Import Third-party Dependencies
import {
  SceneGameExport,
  type SceneDocument
} from "@jolly-pixel/asset.scene/client";
import type { AssetLease } from "@jolly-pixel/asset-server/client";
import type { Systems } from "@jolly-pixel/ecs";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import type { SceneAccess } from "../access/SceneAccess.ts";

export interface SceneLease extends Pick<
  AssetLease<SceneDocument>,
  "document" | "ready" | "release"
> {
  readonly access: Pick<SceneAccess, "can" | "subscribe">;
}

export type PrefabLease = Pick<SceneLease, "document" | "access">;

export type SceneLeaser = (sceneId: string) => SceneLease;

export type PrefabScenesEvents = {
  change: (sceneId: string) => void;
  accessChange: () => void;
};

interface LeasedScene {
  lease: SceneLease;
  loaded: boolean;
  unsubscribe: () => void;
}

export class PrefabScenes
  extends Emitter<PrefabScenesEvents>
  implements Systems.ScenePrefabs {
  #open: SceneLeaser;
  #scenes = new Map<string, LeasedScene>();
  #retained = new Set<string>();
  #pinned = new Set<string>();
  #releasing = false;

  constructor(
    open: SceneLeaser
  ) {
    super();
    this.#open = open;
  }

  find(
    sceneId: string
  ): Systems.ScenePrefabFile | null {
    const scene = this.#scenes.get(sceneId) ?? this.#lease(sceneId);

    if (scene === null) {
      return null;
    }

    const game = new SceneGameExport(scene.lease.document.tree);

    return {
      actors: game.actors(),
      templates: game.templates()
    };
  }

  prefab(
    sceneId: string
  ): PrefabLease | null {
    return this.#scenes.get(sceneId)?.lease ?? null;
  }

  loaded(
    sceneId: string
  ): boolean {
    return this.#scenes.get(sceneId)?.loaded === true;
  }

  pin(
    sceneIds: Iterable<string>
  ): void {
    this.#pinned = new Set(sceneIds);
    for (const sceneId of this.#pinned) {
      if (!this.#scenes.has(sceneId)) {
        this.#lease(sceneId);
      }
    }
    this.#scheduleRelease();
  }

  retain(
    sceneIds: Iterable<string>
  ): void {
    this.#retained = new Set(sceneIds);
    this.#scheduleRelease();
  }

  dispose(): void {
    for (const { lease, unsubscribe } of this.#scenes.values()) {
      unsubscribe();
      lease.release();
    }
    this.#scenes.clear();
  }

  #scheduleRelease(): void {
    if (this.#releasing) {
      return;
    }

    this.#releasing = true;
    queueMicrotask(() => {
      this.#releasing = false;
      for (const [sceneId, { lease, unsubscribe }] of this.#scenes) {
        if (!this.#retained.has(sceneId) && !this.#pinned.has(sceneId)) {
          this.#scenes.delete(sceneId);
          unsubscribe();
          lease.release();
        }
      }
    });
  }

  #lease(
    sceneId: string
  ): LeasedScene | null {
    let lease: SceneLease;
    try {
      lease = this.#open(sceneId);
    }
    catch {
      return null;
    }

    const changed = (): void => {
      if (this.#scenes.get(sceneId)?.lease === lease) {
        this.emit("change", sceneId);
      }
    };
    const unsubscribers = [
      lease.document.subscribe("change", changed),
      lease.document.subscribe("reset", changed),
      lease.access.subscribe(() => {
        if (this.#scenes.get(sceneId)?.lease === lease) {
          this.emit("accessChange");
        }
      })
    ];
    const scene: LeasedScene = {
      lease,
      loaded: false,
      unsubscribe: () => {
        for (const unsubscribe of unsubscribers) {
          unsubscribe();
        }
      }
    };
    this.#scenes.set(sceneId, scene);
    lease.ready.then(() => {
      scene.loaded = true;
      changed();
    }, () => undefined);

    return scene;
  }
}
