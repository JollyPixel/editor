// Import Internal Dependencies
import {
  type ActorComponent,
  lifecycleOf
} from "../../actor/ActorComponent.ts";
import type { ComponentWiring } from "../../actor/ComponentLifecycle.ts";
import type { ComponentRef } from "../../actor/LiveRef.ts";
import type { ComponentClass } from "../types.ts";
import type { Behavior } from "./Behavior.ts";
import {
  getBehaviorMetadata,
  type BehaviorInputListenerMetadata,
  type BehaviorKey,
  type BehaviorMetadata
} from "./decorators/BehaviorMetadata.ts";
import { INPUT_LISTENER_TARGETS } from "./decorators/InputListener.ts";

type BehaviorRecord = Behavior<any> & Record<PropertyKey, any>;

interface Requirement {
  readonly type: ComponentClass;
  readonly ref: ComponentRef;
  held: ActorComponent<any> | null;
}

// CONSTANTS
const kUndecorated: BehaviorMetadata = {
  properties: new Map(),
  components: new Map(),
  requirements: new Set(),
  inputListeners: [],
  editorPreview: false
};

export class BehaviorWiring implements ComponentWiring {
  #behavior: BehaviorRecord;
  #metadata: BehaviorMetadata;
  #initialProperties: Readonly<Record<string, unknown>>;
  #requirements: Requirement[] = [];
  #checked = false;

  constructor(
    behavior: Behavior<any>,
    initialProperties: Readonly<Record<string, unknown>> = {}
  ) {
    this.#behavior = behavior;
    this.#metadata = getBehaviorMetadata(Object.getPrototypeOf(behavior)) ?? kUndecorated;
    this.#initialProperties = initialProperties;
  }

  connect(): void {
    Object.assign(this.#behavior, this.#initialProperties);
    this.#initialProperties = {};
    this.#resolveProperties();
    this.#findSiblings();
    if (!this.#behavior.previewing) {
      this.#listenToInputs();
    }
    this.#requirements = Array.from(this.#metadata.requirements, (type) => {
      const ref = this.#behavior.actor.componentRef(type);

      return {
        type,
        ref,
        held: ref.current
      };
    });
  }

  meetRequirements(): boolean {
    let met = true;
    for (const { type, ref } of this.#requirements) {
      if (ref.current === null) {
        met = false;
        if (!this.#checked) {
          this.#warnMissing("requirement", type.name);
        }
      }
    }
    this.#checked = true;
    if (!met) {
      return false;
    }

    for (const requirement of this.#requirements) {
      const { current } = requirement.ref;
      if (requirement.held !== current) {
        requirement.held = current;
        this.#refreshSiblings(requirement.type);
      }
    }

    return true;
  }

  #resolveProperties(): void {
    const { actors } = this.#behavior.actor.world.sceneManager;
    for (const [name, { property }] of this.#metadata.properties) {
      const value: unknown = this.#behavior[name] ?? null;
      const resolved = property.resolve(value, actors);
      this.#behavior[name] = resolved;
      if (value !== null && resolved === null && !this.#behavior.previewing) {
        this.#warnMissing("reference", name);
      }
    }
  }

  #findSiblings(): void {
    for (const [name, type] of this.#metadata.components) {
      if (name in this.#behavior) {
        this.#findSibling(name, type);
      }
      else {
        this.#warnMissing("component", name);
      }
    }
  }

  #refreshSiblings(
    required: ComponentClass
  ): void {
    for (const [name, type] of this.#metadata.components) {
      const guaranteed = required === type || required.prototype instanceof type;
      if (guaranteed && name in this.#behavior) {
        this.#findSibling(name, type);
      }
    }
  }

  #findSibling(
    name: BehaviorKey,
    type: ComponentClass
  ): void {
    this.#behavior[name] = this.#behavior.actor.findComponent(type) ?? undefined;
  }

  #listenToInputs(): void {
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
    const listener = lifecycleOf(behavior).whileLive(behavior[methodName]);

    target.on(event, listener);
    behavior.addTeardown(() => target.off(event, listener));
  }

  #warnMissing(
    kind: string,
    name: BehaviorKey
  ): void {
    this.#behavior.actor.world.logger.child({
      namespace: "ecs.behavior"
    }).warn(`Behavior ${kind} not found`, {
      behavior: this.#behavior.constructor.name,
      name: String(name)
    });
  }
}
