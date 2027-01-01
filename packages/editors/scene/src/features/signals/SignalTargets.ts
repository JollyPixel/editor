// Import Third-party Dependencies
import {
  AssetReference,
  type AssetReferenceData
} from "@jolly-pixel/asset";
import {
  isSceneInstance,
  type SceneActorView,
  type SceneComponentView,
  type SceneConnectionBodyView,
  type SceneConnectionView,
  type SceneGameSignalJSON
} from "@jolly-pixel/asset.scene/client";
import type {
  ComponentSignals,
  DeclaredMember
} from "@jolly-pixel/asset.scene/contract";
import {
  SCRIPT_MODULE_ASSET,
  Systems
} from "@jolly-pixel/ecs";
import type { JollyOption } from "@jolly-pixel/ui";

// Import Internal Dependencies
import type { SceneEditing } from "../../editing/SceneEditing.ts";
import { withInstanceComponents } from "../../scene/expandedNodes.ts";
import {
  ReachableActor,
  ReachableActors
} from "../../scene/ReachableActors.ts";

export type SignalTargetsSource = Pick<
  SceneEditing,
  | "document"
  | "isolation"
  | "live"
  | "components"
  | "assetSlots"
  | "assets"
>;

export interface SignalComponent {
  entry: SceneComponentView;
  actorId: string;
  actorName: string;
  label: string;
  signals: ComponentSignals | null;
}

export interface IncomingConnection {
  source: SignalComponent;
  connection: SceneConnectionView;
}

// CONSTANTS
export const ACTOR_ACTION_LABELS: Readonly<Record<Systems.SceneActorAction, string>> = {
  show: "Show",
  hide: "Hide",
  toggle: "Show or hide",
  destroy: "Destroy"
};

export function signature(
  member: DeclaredMember
): string {
  const params = member.params.map(
    ({ name, type }) => (type === "" ? name : `${name}: ${type}`)
  );

  return `${member.key}(${params.join(", ")})`;
}

export class SignalTargets {
  #source: SignalTargetsSource;
  #reachable: ReachableActors;
  #components = new Map<string, SignalComponent | null>();

  constructor(
    source: SignalTargetsSource
  ) {
    this.#source = source;
    this.#reachable = new ReachableActors(source);
  }

  component(
    id: string
  ): SignalComponent | null {
    let component = this.#components.get(id);
    if (component === undefined) {
      component = this.#resolve(id);
      this.#components.set(id, component);
    }

    return component;
  }

  emitters(
    actorId: string
  ): SignalComponent[] {
    const { live } = this.#source;
    const actor = live.actorEntry(actorId);
    if (actor === null) {
      return [];
    }

    const inner = isSceneInstance(actor) ? [...live.expandedActors(actorId)] : [];

    return [
      ...this.#componentsIn(withInstanceComponents(actor, live))
        .filter(({ entry, signals }) => signals === null ||
          signals.signals.length > 0 ||
          signals.methods.length > 0 ||
          (entry.connections ?? []).length > 0),
      ...inner
        .flatMap((node) => this.#componentsIn(withInstanceComponents(node, live)))
        .filter(({ entry, signals }) => (signals?.signals.length ?? 0) > 0 ||
          (entry.connections ?? []).length > 0)
    ];
  }

  * incoming(
    actorId: string
  ): IterableIterator<IncomingConnection> {
    const actor = this.#source.live.actorEntry(actorId);
    const receivers = new Set([
      actorId,
      ...actor === null ?
        [] :
        withInstanceComponents(actor, this.#source.live).components.map(({ id }) => id)
    ]);
    for (const { actor: { components } } of this.#reachable.list()) {
      for (const entry of components) {
        for (const connection of entry.connections ?? []) {
          const { source, receiver } = Systems.SceneConnection.from(connection);
          const emitter = source.kind === "signal" && receiver !== null && receivers.has(receiver.id) ?
            this.component(entry.id) :
            null;
          if (emitter !== null) {
            yield {
              source: emitter,
              connection
            };
          }
        }
      }
    }
  }

  componentOptions(): JollyOption<string>[] {
    return this.#reachable.list().flatMap((owner) => owner.actor.components.flatMap(({ id }) => {
      const component = this.component(id);

      return component === null || (component.signals?.methods.length ?? 0) === 0 ? [] : [
        {
          value: id,
          label: component.label,
          group: component.actorName
        }
      ];
    }));
  }

  actorOptions(): JollyOption<string>[] {
    return this.#reachable.options();
  }

  methodOptions(
    componentId: string
  ): JollyOption<string>[] {
    return this.#memberOptions(this.component(componentId)?.signals?.methods);
  }

  gameSignalOptions(
    script: AssetReferenceData
  ): JollyOption<string>[] {
    return this.#memberOptions(this.#gameSignals(script));
  }

  describe(
    componentId: string,
    connection: SceneConnectionBodyView
  ): string {
    const { effect } = Systems.SceneConnection.from(connection);
    switch (effect.kind) {
      case "method":
        return effect.target === componentId ?
          `${effect.method}()` :
          `${this.#componentLabel(effect.target)}.${effect.method}()`;
      case "action":
        return `${ACTOR_ACTION_LABELS[effect.action]} ${
          effect.actor === this.component(componentId)?.actorId ?
            "this actor" :
            this.#actorLabel(effect.actor)
        }`;
      default:
        return `Emit ${this.describeGameSignal(effect.signal)}`;
    }
  }

  describeGameSignal(
    { script, name }: Readonly<SceneGameSignalJSON>
  ): string {
    return `${name} (${this.#source.assetSlots.name(script)})`;
  }

  problem(
    componentId: string,
    file: SceneConnectionBodyView
  ): string | null {
    const connection = Systems.SceneConnection.from(file);

    return this.#gameSignalProblem(connection.gameSignal) ??
      this.#effectProblem(componentId, connection);
  }

  #gameSignalProblem(
    signal: Readonly<SceneGameSignalJSON> | null
  ): string | null {
    if (signal === null) {
      return null;
    }

    const { script, name } = signal;
    const { assetSlots } = this.#source;
    if (!assetSlots.canLoad(new AssetReference(script.id, SCRIPT_MODULE_ASSET))) {
      return "The script of the game signal no longer exists.";
    }
    const declared = this.#gameSignals(script);

    return declared === null || declared.some(({ key }) => key === name) ?
      null :
      `${assetSlots.name(script)} exports no signal ${name}.`;
  }

  #effectProblem(
    componentId: string,
    { source, effect }: Pick<Systems.SceneConnection, "source" | "effect">
  ): string | null {
    switch (effect.kind) {
      case "method":
        return this.#methodProblem(effect, this.#declaredSignal(componentId, source));
      case "action":
        return this.#source.live.actorEntry(effect.actor) === null ?
          "The target actor no longer exists." :
          null;
      default:
        return null;
    }
  }

  #methodProblem(
    { target: targetId, method: name }: Systems.SceneMethodEffectFile,
    sent: DeclaredMember | undefined
  ): string | null {
    const target = this.component(targetId);
    if (target === null) {
      return "The target component no longer exists.";
    }
    if (target.signals === null) {
      return null;
    }

    const method = target.signals.methods.find(({ key }) => key === name);
    if (method === undefined) {
      return `${target.label} has no method ${name}.`;
    }

    return sent !== undefined && method.params.length > sent.params.length ?
      `${name} takes ${method.params.length} arguments, ` +
      `the signal sends ${sent.params.length}.` :
      null;
  }

  #declaredSignal(
    componentId: string,
    source: Systems.SceneConnectionSource
  ): DeclaredMember | undefined {
    const [declared, name] = source.kind === "game" ?
      [this.#gameSignals(source.signal.script), source.signal.name] :
      [this.component(componentId)?.signals?.signals, source.name];

    return declared?.find(({ key }) => key === name);
  }

  #gameSignals(
    script: AssetReferenceData
  ): readonly DeclaredMember[] | null {
    return this.#source.assets.gameSignals(script);
  }

  #memberOptions(
    members: readonly DeclaredMember[] | null | undefined
  ): JollyOption<string>[] {
    return (members ?? []).map((member) => {
      return {
        value: member.key,
        label: signature(member)
      };
    });
  }

  #componentLabel(
    id: string
  ): string {
    const component = this.component(id);

    return component === null ?
      "Missing component" :
      `${component.actorName} › ${component.label}`;
  }

  #actorLabel(
    id: string
  ): string {
    return this.#reachable.find(id)?.label ??
      this.#source.live.actorEntry(id)?.name ??
      "Missing actor";
  }

  #componentsIn(
    actor: SceneActorView
  ): SignalComponent[] {
    return actor.components.flatMap(({ id }) => this.component(id) ?? []);
  }

  #resolve(
    id: string
  ): SignalComponent | null {
    const {
      live,
      components,
      assetSlots,
      assets
    } = this.#source;
    const entry = live.componentEntry(id);
    const owner = this.#reachable.owner(id) ?? this.#outOfScopeOwner(id);
    if (entry === null || owner === null) {
      return null;
    }

    return {
      entry,
      actorId: owner.actor.id,
      actorName: owner.label,
      label: components.summary(entry, assetSlots).label,
      signals: components.signals(entry, assets)
    };
  }

  #outOfScopeOwner(
    componentId: string
  ): ReachableActor | null {
    const { tree } = this.#source.document;
    const ownerId = tree.componentOwner(componentId);
    const owner = ownerId === undefined ? undefined : tree.actor(ownerId);

    return owner === undefined ? null : new ReachableActor(owner, null);
  }
}
