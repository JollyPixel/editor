// Import Third-party Dependencies
import {
  EnvironmentLink,
  type EnvironmentFile,
  type EnvironmentOpener
} from "@jolly-pixel/asset.environment/client";
import type { SceneEnvironmentJSON } from "@jolly-pixel/asset.scene/client";
import type {
  EnvironmentEdits,
  EnvironmentEditsLease
} from "@jolly-pixel/editor.environment";
import { Systems } from "@jolly-pixel/ecs";
import { Teardown } from "@jolly-pixel/utils";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import {
  SCENE_HISTORY_SCOPE,
  type SceneHistory
} from "../history/sceneHistory.ts";

export interface LinkedEnvironmentOptions {
  open: EnvironmentOpener<EnvironmentEditsLease>;
  history: Pick<SceneHistory, "register">;
}

export type LinkedEnvironmentEvents = {
  change: () => void;
};

export class LinkedEnvironment extends Emitter<LinkedEnvironmentEvents> {
  #link: EnvironmentLink<EnvironmentEditsLease>;
  #edits: EnvironmentEdits | null = null;
  #ready = Promise.resolve();

  constructor(
    options: LinkedEnvironmentOptions
  ) {
    super();
    const { history } = options;
    this.#link = new EnvironmentLink(options.open, (lease) => {
      this.#edits = lease?.edits ?? null;
      this.#ready = lease === null ?
        Promise.resolve() :
        lease.ready.catch(() => undefined);
      this.emit("change");
      if (lease === null) {
        return null;
      }

      const teardown = new Teardown();
      teardown.defer(lease.edits.subscribe("change", () => this.emit("change")));
      teardown.defer(history.register(lease.document.history({
        id: `environment:${this.#link.assetId}`,
        scope: SCENE_HISTORY_SCOPE
      })));

      return () => teardown.run();
    });
  }

  get edits(): EnvironmentEdits | null {
    return this.#edits;
  }

  get ready(): Promise<void> {
    return this.#ready;
  }

  get file(): Readonly<EnvironmentFile> {
    return this.#edits?.file ?? Systems.ENVIRONMENT_PRESETS.default;
  }

  link(
    environment: SceneEnvironmentJSON
  ): void {
    this.#link.link(environment?.id ?? null);
  }

  dispose(): void {
    this.#link.dispose();
  }
}
