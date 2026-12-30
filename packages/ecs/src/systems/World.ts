// Import Third-party Dependencies
import type { AssetCoordinator } from "@jolly-pixel/asset";
import { Input } from "@jolly-pixel/controls";
import type {
  FrameSchedule,
  GameLoop
} from "@jolly-pixel/loop";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import type { Renderer } from "./rendering/Renderer.ts";
import {
  Actor,
  type ActorOptions
} from "../actor/index.ts";
import { SceneManager } from "./scene/SceneManager.ts";
import type { SceneGraph } from "./scene/SceneGraph.ts";
import { Logger } from "./Logger.ts";
import { WorldTime } from "./WorldTime.ts";
import { Timers } from "./Timers.ts";
import type { BackendAudio } from "./SceneBackend.ts";

export type WorldEvents = {
  beforeFixedUpdate: (dt: number) => void;
  afterFixedUpdate: (dt: number) => void;
  beforeUpdate: (dt: number) => void;
  afterUpdate: (dt: number) => void;
  invalidate: () => void;
};

export type WorldKeepAlive = () => boolean;

interface KeepAliveEntry {
  predicate: WorldKeepAlive;
}

export interface WorldOptions<
  TContext = WorldDefaultContext
> {
  enableOnExit?: boolean;
  /**
   * When no `logger` is given, the default one writes every level and
   * namespace.
   */
  debug?: boolean;
  /**
   * Shared as `world.logger`; the world, its scenes and their components log
   * through children of it.
   * @default a logger that writes warnings and errors
   */
  logger?: Logger;

  /**
   * Mirrors the actors on the backend; the world's `SceneManager` is built
   * on it.
   */
  graph: SceneGraph;
  input?: Input;
  /**
   * Master volume owner.
   * @default graph.createAudio()
   */
  audio?: BackendAudio;
  context?: TContext;
  assetCoordinator: AssetCoordinator;
}

export interface WorldDefaultContext {
  [key: string]: unknown;
}

export interface WorldAudio {
  volume: number;
}

export class World<
  T = unknown,
  TContext = WorldDefaultContext
> extends Emitter<WorldEvents> {
  renderer: Renderer<T>;
  input: Input;
  readonly sceneManager: SceneManager<TContext>;
  audio: BackendAudio;
  context: TContext;
  assetCoordinator: AssetCoordinator;

  readonly debug: boolean;
  readonly logger: Logger;
  readonly time = new WorldTime();
  readonly timers = new Timers();

  #loop: GameLoop | null = null;
  #worldLogger: Logger;
  #running = false;
  #keepAlives = new Set<KeepAliveEntry>();

  constructor(
    renderer: Renderer<T>,
    options: WorldOptions<TContext>
  ) {
    super();

    const {
      graph,
      input = new Input(
        renderer.canvas,
        { enableOnExit: options.enableOnExit ?? false }
      ),
      audio = graph.createAudio(),
      context = Object.create(null),
      assetCoordinator
    } = options;

    this.debug = options.debug ?? false;
    this.logger = options.logger ?? new Logger({
      level: this.debug ? "trace" : "info",
      namespaces: this.debug ? ["*"] : []
    });
    this.#worldLogger = this.logger.child({
      namespace: "ecs.world"
    });

    this.renderer = renderer;
    this.input = input;
    this.audio = audio;
    this.context = context;
    this.assetCoordinator = assetCoordinator;
    this.sceneManager = new SceneManager(this, graph);

    this.keepAlive(() => this.timers.pending);
  }

  get loop(): GameLoop {
    if (this.#loop === null) {
      throw new Error("No game loop drives this world: only a runtime sets world.loop.");
    }

    return this.#loop;
  }

  set loop(
    value: GameLoop
  ) {
    this.#loop = value;
  }

  createActor(
    name: string,
    options: Omit<ActorOptions<TContext>, "name"> = {}
  ): Actor<TContext> {
    return new Actor<TContext>(this, {
      name,
      ...options
    });
  }

  connect() {
    this.#worldLogger.debug("Connecting world");

    this.input.connect();
    this.renderer.observeResize();
    this.sceneManager.awake();

    return this;
  }

  disconnect() {
    this.#worldLogger.debug("Disconnecting world");

    this.input.disconnect();
    this.renderer.unobserveResize();

    return this;
  }

  get running(): boolean {
    return this.#running;
  }

  get animating(): boolean {
    for (const { predicate } of this.#keepAlives) {
      if (predicate()) {
        return true;
      }
    }

    return false;
  }

  invalidate(): void {
    this.emit("invalidate");
  }

  keepAlive(
    predicate: WorldKeepAlive
  ): () => void {
    const entry: KeepAliveEntry = { predicate };
    this.#keepAlives.add(entry);
    this.invalidate();

    return () => {
      this.#keepAlives.delete(entry);
    };
  }

  start() {
    this.#worldLogger.debug("Starting world");
    this.input.exited = false;
    this.#running = true;

    return this;
  }

  stop() {
    this.#worldLogger.debug("Stopping world");
    this.#running = false;
    this.input.exited = true;

    return this;
  }

  dispose() {
    this.#worldLogger.debug("Disposing world");

    this.stop();
    this.disconnect();
    this.renderer.dispose();

    return this;
  }

  tick(
    schedule: FrameSchedule
  ): boolean {
    if (!this.#running) {
      return false;
    }

    this.sceneManager.beginFrame();
    this.time.advanceFrame(schedule);
    this.timers.advance(this.time.elapsed);
    this.input.sample();

    const fixedDt = schedule.fixedDelta / 1000;
    for (let stepIndex = 0; stepIndex < schedule.steps; stepIndex++) {
      this.input.publish("step");

      this.emit(
        "beforeFixedUpdate",
        fixedDt
      );
      this.sceneManager.fixedUpdate(
        fixedDt,
        stepIndex
      );
      this.emit(
        "afterFixedUpdate",
        fixedDt
      );
      this.time.advanceStep(fixedDt);
    }

    if (schedule.render) {
      const dt = this.time.delta;

      this.input.publish("frame");
      this.emit(
        "beforeUpdate",
        dt
      );
      this.sceneManager.update(
        dt,
        schedule.alpha
      );
      this.renderer.draw(this.sceneManager.graph);
      this.emit(
        "afterUpdate",
        dt
      );
    }

    return this.#endFrame();
  }

  #endFrame(): boolean {
    this.sceneManager.endFrame();

    if (this.input.exited) {
      this.renderer.clear();

      return true;
    }

    return false;
  }
}
