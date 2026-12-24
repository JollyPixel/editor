// Import Internal Dependencies
import { HeadlessWorld } from "../../../src/systems/HeadlessWorld.ts";
import {
  Scene,
  type SceneOptions
} from "../../../src/systems/scene/Scene.ts";
import { createSceneAssets } from "./sceneAssets.ts";

export interface RecordedSceneOptions extends SceneOptions {
  prepare?: () => Promise<void> | void;
  awake?: () => void;
}

export class RecordedScene extends Scene {
  readonly calls: string[];
  #options: RecordedSceneOptions;

  constructor(
    name: string,
    calls: string[],
    options: RecordedSceneOptions = {}
  ) {
    super(name, options);
    this.calls = calls;
    this.#options = options;
  }

  override prepare() {
    return this.#options.prepare?.();
  }

  override awake() {
    this.calls.push(`${this.name}.awake`);
    this.#options.awake?.();
  }

  override start() {
    this.calls.push(`${this.name}.start`);
  }

  override update(deltaTime: number) {
    this.calls.push(`${this.name}.update ${deltaTime}`);
  }

  override fixedUpdate(deltaTime: number) {
    this.calls.push(`${this.name}.fixedUpdate ${deltaTime}`);
  }

  override destroy() {
    this.calls.push(`${this.name}.destroy`);
  }
}

export function createSceneWorld(
  assetIds: readonly string[] = []
) {
  const assets = createSceneAssets(assetIds);
  const world = new HeadlessWorld({ assetCoordinator: assets.coordinator });
  const { sceneManager } = world;
  const calls: string[] = [];

  return {
    world,
    sceneManager,
    assets,
    calls,
    createScene: (name: string, options: RecordedSceneOptions = {}) => new RecordedScene(
      name,
      calls,
      options
    ),
    activate(scene: Scene) {
      sceneManager.loadScene(scene);
      sceneManager.beginFrame();
    }
  };
}
