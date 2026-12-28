// Import Internal Dependencies
import type { Actor } from "../../actor/Actor.ts";
import { whileLive } from "../../actor/whileLive.ts";
import type { ComponentClass } from "../types.ts";
import {
  getBehaviorMetadata,
  type BehaviorInputListenerMetadata,
  type BehaviorMetadata
} from "./decorators/BehaviorMetadata.ts";
import { INPUT_LISTENER_TARGETS } from "./decorators/InputListener.ts";
import { BehaviorRequirements } from "./BehaviorRequirements.ts";
import { bindScenePropertyValue } from "./ScenePropertyValue.ts";

export interface InitializableBehavior {
  actor: Actor<any>;
  readonly previewing: boolean;
  readonly live: boolean;
  addTeardown(teardown: () => void): void;
}

type BehaviorRecord = InitializableBehavior & Record<PropertyKey, any>;

export class BehaviorInitializer {
  #behavior: BehaviorRecord;
  #metadata: BehaviorMetadata;

  static for(
    behavior: InitializableBehavior
  ): BehaviorInitializer | null {
    const proto = Object.getPrototypeOf(behavior);
    const metadata = getBehaviorMetadata(proto);
    if (!metadata) {
      return null;
    }

    return new BehaviorInitializer(behavior, metadata);
  }

  constructor(
    behavior: InitializableBehavior,
    metadata: BehaviorMetadata
  ) {
    this.#behavior = behavior as BehaviorRecord;
    this.#metadata = metadata;
  }

  get behaviorName(): string {
    return this.#behavior.constructor.name;
  }

  load(): void {
    this.#resolveProperties();
    this.#resolveActorComponents();
    if (!this.#behavior.previewing) {
      this.#resolveInputListeners();
    }
  }

  createRequirements(): BehaviorRequirements | null {
    const { requirements } = this.#metadata;
    if (requirements.size === 0) {
      return null;
    }

    return new BehaviorRequirements(this.#behavior.actor, {
      types: requirements,
      onChange: (type) => this.#refreshFields(type),
      onMissing: (type) => this.#warnMissing("requirement", type.name)
    });
  }

  #warnMissing(
    kind: string,
    name: PropertyKey
  ): void {
    const logger = this.#behavior.actor.world.logger.child({
      namespace: "ecs.behavior"
    });
    logger.warn(`Behavior ${kind} not found`, {
      behavior: this.behaviorName,
      name: String(name)
    });
  }

  #resolveInputListeners(): void {
    for (const listener of this.#metadata.inputListeners) {
      if (listener.methodName in this.#behavior) {
        this.#listenToInput(listener);
      }
      else {
        this.#warnMissing("method", listener.methodName);
      }
    }
  }

  #listenToInput(
    { device, event, methodName }: BehaviorInputListenerMetadata
  ): void {
    const behavior = this.#behavior;
    const target = INPUT_LISTENER_TARGETS[device](behavior.actor.world.input);
    const listener = whileLive(behavior, behavior[methodName]);

    target.on(event, listener);
    behavior.addTeardown(() => target.off(event, listener));
  }

  #resolveProperties(): void {
    const scope = {
      findActor: (persistentId: string) => this.#resolveActor(persistentId)
    };

    for (const [propertyName, { type }] of this.#metadata.properties) {
      this.#behavior[propertyName] = bindScenePropertyValue(
        type,
        this.#behavior[propertyName],
        scope
      );
    }
  }

  #resolveActor(
    persistentId: string
  ): Actor<any> | null {
    const actor = this.#behavior.actor.world.sceneManager.actors.find(
      persistentId
    );
    if (actor === null || actor.pendingForDestruction) {
      this.#warnMissing("actor", persistentId);

      return null;
    }

    return actor;
  }

  #refreshFields(
    required: ComponentClass
  ): void {
    for (const [name, type] of this.#metadata.components) {
      const guaranteed = required === type || required.prototype instanceof type;
      if (guaranteed && name in this.#behavior) {
        this.#behavior[name] = this.#behavior.actor.components.find(type);
      }
    }
  }

  #resolveActorComponents(): void {
    for (const [componentName, ComponentClass] of this.#metadata.components) {
      if (!(componentName in this.#behavior)) {
        this.#warnMissing("component", componentName);
        continue;
      }

      this.#behavior[componentName] = this.#behavior.actor.components.find(
        ComponentClass
      ) ?? undefined;
    }
  }
}
