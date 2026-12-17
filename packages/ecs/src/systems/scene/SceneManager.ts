// Import Third-party Dependencies
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import type { Actor } from "../../actor/index.ts";
import type {
  World,
  WorldDefaultContext
} from "../World.ts";
import type { Scene } from "./Scene.ts";
import type { Logger } from "../Logger.ts";
import { ActorRegistry } from "./ActorRegistry.ts";
import {
  ManagedSceneLoad,
  type SceneLoad,
  type SceneLoadOptions
} from "./SceneLoad.ts";
import type { SceneGraph } from "./SceneGraph.ts";
import type { SceneSource } from "./SceneSource.ts";
import type { BackendSceneGraph } from "../SceneBackend.ts";

export type SceneEvents<TContext = WorldDefaultContext> = {
  sceneChanged: (
    scene: Scene<TContext>
  ) => void;
  sceneDestroyed: (
    scene: Scene<TContext>
  ) => void;
  sceneLoadRequested: (
    load: SceneLoad<TContext>
  ) => void;
  sceneLoadChanged: (
    load: SceneLoad<TContext>
  ) => void;
};

export class SceneManager<
  TContext = WorldDefaultContext
> extends Emitter<SceneEvents<TContext>> {
  readonly graph: BackendSceneGraph;
  readonly actors: ActorRegistry<TContext>;
  sceneSource: SceneSource<TContext> | null = null;

  #world: World<any, TContext>;
  #logger: Logger;
  #load: ManagedSceneLoad<TContext> | null = null;
  #currentScene: Scene<TContext> | null = null;
  #startPending = false;

  constructor(
    world: World<any, TContext>,
    graph: SceneGraph
  ) {
    super();
    this.#world = world;
    this.#logger = world.logger.child({
      namespace: "ecs.scene-manager"
    });
    this.graph = graph as BackendSceneGraph;
    this.actors = new ActorRegistry(graph);
  }

  get tree() {
    return this.actors.tree;
  }

  get currentScene(): Scene<TContext> | null {
    return this.#currentScene;
  }

  get sceneLoad(): SceneLoad<TContext> | null {
    return this.#load;
  }

  awake() {
    this.actors.awake();
  }

  loadScene(
    scene: Scene<TContext>,
    options: SceneLoadOptions = {}
  ): SceneLoad<TContext> {
    this.#load?.cancel();

    const load = new ManagedSceneLoad(
      scene,
      options,
      (changed) => this.emit("sceneLoadChanged", changed)
    );
    this.#load = load;
    this.emit("sceneLoadRequested", load);
    load.run(this.#world.assetCoordinator);

    return load;
  }

  loadSceneAsset(
    ref: string,
    options: SceneLoadOptions = {}
  ): SceneLoad<TContext> {
    if (this.sceneSource === null) {
      throw new Error(`No scene source to load scene "${ref}" from.`);
    }

    return this.loadScene(this.sceneSource.scene(ref), options);
  }

  unloadScene(
    scene: Scene<TContext>
  ): void {
    if (this.#load?.scene === scene) {
      this.#load.cancel();
    }
    if (this.#currentScene === scene) {
      this.#teardown(scene);
      this.#currentScene = null;
      this.#startPending = false;
    }
  }

  beginFrame() {
    const load = this.#load;
    if (load?.activatable) {
      this.#activate(load.scene);
      load.activate();
    }

    if (this.#startPending) {
      this.#startPending = false;
      this.#currentScene?.start();
    }

    this.actors.beginFrame();
  }

  fixedUpdate(
    deltaTime: number,
    stepIndex = 0
  ) {
    this.actors.fixedUpdate(deltaTime, stepIndex);
    this.#currentScene?.fixedUpdate(deltaTime, stepIndex);
  }

  update(
    deltaTime: number,
    alpha = 0
  ) {
    this.actors.update(deltaTime, alpha);
    this.#currentScene?.update(deltaTime, alpha);
  }

  endFrame() {
    this.actors.endFrame();
  }

  findActor(
    name: string
  ): Actor<TContext> | null {
    return this.tree.findActor(name);
  }

  #activate(
    scene: Scene<TContext>
  ): void {
    if (this.#currentScene !== null) {
      this.#teardown(this.#currentScene);
    }

    this.#logger.info("Scene changed", {
      scene: scene.name
    });

    scene.world = this.#world;
    this.#currentScene = scene;

    scene.awake();
    this.actors.awake();

    this.#startPending = true;
    this.emit("sceneChanged", scene);
  }

  #teardown(
    scene: Scene<TContext>
  ): void {
    this.#logger.debug("Tearing down current scene", {
      scene: scene.name
    });

    this.emit("sceneDestroyed", scene);
    scene.destroy();

    this.actors.clear();
  }
}
