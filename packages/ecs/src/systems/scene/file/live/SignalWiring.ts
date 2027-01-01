// Import Third-party Dependencies
import {
  AssetReference,
  type AssetReferenceData
} from "@jolly-pixel/asset";

// Import Internal Dependencies
import {
  SignalEvent,
  type SignalConnection,
  type SignalListener
} from "../../../../actor/Signal.ts";
import type { Actor } from "../../../../actor/Actor.ts";
import {
  type ActorComponent,
  lifecycleOf
} from "../../../../actor/ActorComponent.ts";
import type { Logger } from "../../../Logger.ts";
import type { SceneLookup } from "../definitions/ComponentBindings.ts";
import type { ComponentDefinitions } from "../definitions/ComponentDefinitions.ts";
import {
  SceneConnection,
  type SceneConnectionEffect,
  type SceneConnectionSource
} from "../SceneConnection.ts";
import type {
  SceneActorAction,
  SceneActorFile,
  SceneConnectionFile,
  SceneGameSignalFile
} from "../SceneFile.ts";
import {
  SCRIPT_MODULE_ASSET,
  type ScriptModule
} from "../scriptModule.ts";

export interface ScriptModules {
  canLoad(
    reference: AssetReference<unknown>
  ): boolean;
  get(
    reference: AssetReference<ScriptModule>
  ): ScriptModule;
}

export interface SignalWiringOptions {
  scene: SceneLookup;
  components: Pick<ComponentDefinitions, "method">;
  scripts: ScriptModules;
  logger: Logger;
}

type Receive = SignalListener<unknown[]>;

class WiringProblem {
  readonly reason: string;

  constructor(
    reason: string
  ) {
    this.reason = reason;
  }
}

// CONSTANTS
const kActorActions: Record<SceneActorAction, (actor: Actor<any>) => void> = {
  show: ({ transform }) => {
    transform.visible = true;
  },
  hide: ({ transform }) => {
    transform.visible = false;
  },
  toggle: ({ transform }) => {
    transform.visible = !transform.visible;
  },
  destroy: (actor) => actor.destroy()
};

export class SignalWiring {
  static readonly #wired = new WeakMap<ActorComponent<any>, Map<string, SignalConnection>>();

  static #wiredTo(
    component: ActorComponent<any>
  ): Map<string, SignalConnection> {
    const known = SignalWiring.#wired.get(component);
    if (known !== undefined) {
      return known;
    }

    const wired = new Map<string, SignalConnection>();
    SignalWiring.#wired.set(component, wired);
    lifecycleOf(component).addTeardown(() => {
      for (const connection of wired.values()) {
        connection.disconnect();
      }
    });

    return wired;
  }

  #scene: SceneLookup;
  #components: Pick<ComponentDefinitions, "method">;
  #scripts: ScriptModules;
  #logger: Logger;

  constructor(
    options: SignalWiringOptions
  ) {
    this.#scene = options.scene;
    this.#components = options.components;
    this.#scripts = options.scripts;
    this.#logger = options.logger;
  }

  connect(
    actors: Iterable<SceneActorFile>
  ): void {
    for (const { components } of actors) {
      for (const { id, connections = [] } of components) {
        const component = connections.length === 0 ?
          null :
          this.#scene.component(id);
        if (component !== null) {
          this.#connectAll(id, component, connections);
        }
      }
    }
  }

  #connectAll(
    componentId: string,
    component: ActorComponent<any>,
    connections: Iterable<SceneConnectionFile>
  ): void {
    for (const file of connections) {
      const problem = this.#connect(component, file);
      if (problem !== null) {
        const { id, ...connection } = file;
        this.#logger.warn(`Signal connection skipped: ${problem.reason}`, {
          component: componentId,
          connection: id,
          ...connection
        });
      }
    }
  }

  #connect(
    component: ActorComponent<any>,
    file: SceneConnectionFile
  ): WiringProblem | null {
    const { source, effect, once } = SceneConnection.from(file);
    const signal = this.#findSignal(component, source);
    if (signal instanceof WiringProblem) {
      return signal;
    }
    const receive = this.#findReceive(effect);
    if (receive instanceof WiringProblem) {
      return receive;
    }

    const wired = SignalWiring.#wiredTo(component);
    wired.get(file.id)?.disconnect();
    wired.set(file.id, signal.connect(receive, { once }));

    return null;
  }

  #findSignal(
    component: ActorComponent<any>,
    source: SceneConnectionSource
  ): SignalEvent<unknown[]> | WiringProblem {
    if (source.kind === "game") {
      return this.#findGameSignal(source.signal);
    }

    const signal: unknown = Reflect.get(component, source.name);

    return signal instanceof SignalEvent ? signal : new WiringProblem("signal not found");
  }

  #findReceive(
    effect: SceneConnectionEffect
  ): Receive | WiringProblem {
    switch (effect.kind) {
      case "method": {
        const target = this.#scene.component(effect.target);

        return target === null ?
          new WiringProblem("target not built") :
          this.#findMethod(target, effect.method);
      }
      case "action": {
        const actor = this.#scene.actor(effect.actor);

        return actor === null ? new WiringProblem("actor not built") : () => {
          if (actor.live) {
            kActorActions[effect.action](actor);
          }
        };
      }
      default: {
        const signal = this.#findGameSignal(effect.signal);

        return signal instanceof WiringProblem ? signal : (...args) => signal.emit(...args);
      }
    }
  }

  #findMethod(
    target: ActorComponent<any>,
    name: string
  ): Receive | WiringProblem {
    const lifecycle = lifecycleOf(target);
    const declared = this.#components.method(target, name);
    if (declared !== null) {
      return lifecycle.whileLive(() => declared());
    }

    const method: unknown = Reflect.get(target, name);

    return typeof method === "function" ?
      lifecycle.whileLive((...args: unknown[]) => Reflect.apply(method, target, args)) :
      new WiringProblem("method not found");
  }

  #findGameSignal(
    { script, name }: Readonly<SceneGameSignalFile>
  ): SignalEvent<unknown[]> | WiringProblem {
    const module = this.#findModule(script);
    if (module === null) {
      return new WiringProblem("script not found");
    }
    const signal = Object.hasOwn(module, name) ? module[name] : undefined;

    return signal instanceof SignalEvent ? signal : new WiringProblem("game signal not found");
  }

  #findModule(
    script: AssetReferenceData
  ): ScriptModule | null {
    if (script.kind !== SCRIPT_MODULE_ASSET.kind.value) {
      return null;
    }

    const reference = AssetReference.parse(script, SCRIPT_MODULE_ASSET);

    return this.#scripts.canLoad(reference) ? this.#scripts.get(reference) : null;
  }
}
