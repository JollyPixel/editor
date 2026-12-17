// Import Third-party Dependencies
import type {
  AssetCoordinator,
  AssetLoadProgress,
  AssetRecord
} from "@jolly-pixel/asset";

// Import Internal Dependencies
import type { Scene } from "./Scene.ts";
import type { WorldDefaultContext } from "../World.ts";

export type SceneLoadStatus =
  | "requested"
  | "loading"
  | "ready"
  | "failed"
  | "cancelled"
  | "active";

export type SceneActivation =
  | "automatic"
  | "manual";

export interface SceneLoadOptions {
  /**
   * Controls whether readiness immediately permits scene activation.
   * @default "automatic"
   */
  activation?: SceneActivation;
}

export interface SceneLoad<
  TContext = WorldDefaultContext
> {
  readonly scene: Scene<TContext>;
  readonly status: SceneLoadStatus;
  readonly activationAllowed: boolean;
  readonly completed: number;
  readonly total: number;
  readonly currentAsset: AssetRecord | null;
  readonly error: Error | null;
  readonly done: Promise<void>;

  allowActivation(): void;
  cancel(): void;
}

type SceneLoadChangeHandler<TContext> = (
  load: SceneLoad<TContext>
) => void;

export class ManagedSceneLoad<
  TContext = WorldDefaultContext
> implements SceneLoad<TContext> {
  readonly scene: Scene<TContext>;

  #status: SceneLoadStatus = "requested";
  #activationAllowed: boolean;
  #completed = 0;
  #total = 0;
  #currentAsset: AssetRecord | null = null;
  #error: Error | null = null;
  #onChange: SceneLoadChangeHandler<TContext>;
  #done = Promise.withResolvers<void>();

  constructor(
    scene: Scene<TContext>,
    options: SceneLoadOptions,
    onChange: SceneLoadChangeHandler<TContext>
  ) {
    this.scene = scene;
    this.#activationAllowed = options.activation !== "manual";
    this.#onChange = onChange;
    this.#done.promise.catch(() => undefined);
  }

  get done(): Promise<void> {
    return this.#done.promise;
  }

  get status(): SceneLoadStatus {
    return this.#status;
  }

  get activationAllowed(): boolean {
    return this.#activationAllowed;
  }

  get activatable(): boolean {
    return this.#status === "ready" && this.#activationAllowed;
  }

  get completed(): number {
    return this.#completed;
  }

  get total(): number {
    return this.#total;
  }

  get currentAsset(): AssetRecord | null {
    return this.#currentAsset;
  }

  get error(): Error | null {
    return this.#error;
  }

  run(
    coordinator: AssetCoordinator
  ): void {
    try {
      const preparing = this.scene.prepare();
      if (preparing === undefined) {
        this.#loadAssets(coordinator);
      }
      else {
        void preparing
          .then(() => this.#loadAssets(coordinator))
          .catch((value: unknown) => this.#fail(value));
      }
    }
    catch (value: unknown) {
      this.#fail(value);
    }
  }

  activate(): void {
    if (this.#status === "ready") {
      this.#become("active");
    }
  }

  allowActivation(): void {
    if (this.#activationAllowed || this.#settled) {
      return;
    }

    this.#activationAllowed = true;
    this.#onChange(this);
  }

  cancel(): void {
    if (this.#settled) {
      return;
    }

    this.#become("cancelled");
    this.#done.reject(new Error("Scene load was cancelled."));
  }

  get #loading(): boolean {
    return this.#status === "requested" || this.#status === "loading";
  }

  get #settled(): boolean {
    return !this.#loading && this.#status !== "ready";
  }

  #loadAssets(
    coordinator: AssetCoordinator
  ): void {
    if (this.#status !== "requested") {
      return;
    }

    const batch = coordinator.loadBatch(
      this.scene.assetsToLoad(coordinator),
      {
        onProgress: (progress) => this.#report(progress)
      }
    );
    if (this.#status === "requested") {
      this.#completed = batch.completed;
      this.#total = batch.total;
      this.#become("loading");
    }

    if (batch.status === "ready") {
      this.#ready();
    }
    else {
      void batch.done.then(
        () => this.#ready(),
        (value: unknown) => this.#fail(value)
      );
    }
  }

  #report(
    progress: AssetLoadProgress
  ): void {
    if (this.#status !== "loading") {
      return;
    }

    this.#completed = progress.completed;
    this.#total = progress.total;
    this.#currentAsset = progress.record;
    this.#onChange(this);
  }

  #ready(): void {
    if (!this.#loading) {
      return;
    }

    this.#completed = this.#total;
    this.#become("ready");
    this.#done.resolve();
  }

  #fail(
    value: unknown
  ): void {
    if (!this.#loading) {
      return;
    }

    const error = value instanceof Error ? value : new Error(String(value));
    this.#error = error;
    this.#become("failed");
    this.#done.reject(error);
  }

  #become(
    status: SceneLoadStatus
  ): void {
    this.#status = status;
    this.#onChange(this);
  }
}
