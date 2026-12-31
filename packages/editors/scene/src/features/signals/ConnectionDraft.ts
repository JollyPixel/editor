// Import Third-party Dependencies
import type { AssetReferenceData } from "@jolly-pixel/asset";
import type {
  SceneConnectionBodyJSON,
  SceneConnectionView
} from "@jolly-pixel/asset.scene/client";
import { Systems } from "@jolly-pixel/ecs";

export type ConnectionEffect = Systems.SceneConnectionEffect["kind"];

interface ConnectionDraftFields {
  signal: string | null;
  effect: ConnectionEffect;
  target: string;
  method: string;
  actor: string;
  action: Systems.SceneActorAction;
  script: AssetReferenceData | null;
  gameSignal: string;
  once: boolean;
}

// CONSTANTS
const kEmpty: ConnectionDraftFields = {
  signal: null,
  effect: "method",
  target: "",
  method: "",
  actor: "",
  action: "show",
  script: null,
  gameSignal: "",
  once: false
};

export class ConnectionDraft {
  static emitting(
    componentId: string,
    signal: string
  ): ConnectionDraft {
    return new ConnectionDraft(componentId, null, {
      ...kEmpty,
      signal
    });
  }

  static listening(
    componentId: string,
    actorId: string
  ): ConnectionDraft {
    return new ConnectionDraft(componentId, null, {
      ...kEmpty,
      target: componentId,
      actor: actorId
    });
  }

  static editing(
    componentId: string,
    actorId: string,
    file: SceneConnectionView
  ): ConnectionDraft {
    const { source, effect, gameSignal, once } = Systems.SceneConnection.from(file);
    const blank = source.kind === "signal" ?
      ConnectionDraft.emitting(componentId, source.name) :
      ConnectionDraft.listening(componentId, actorId);

    return new ConnectionDraft(componentId, file.id, {
      ...blank.fields,
      ...effect.kind === "method" ? {
        target: effect.target,
        method: effect.method
      } : {},
      ...effect.kind === "action" ? {
        actor: effect.actor,
        action: effect.action
      } : {},
      effect: effect.kind,
      script: gameSignal?.script ?? null,
      gameSignal: gameSignal?.name ?? "",
      once
    });
  }

  readonly componentId: string;
  readonly connectionId: string | null;
  readonly fields: Readonly<ConnectionDraftFields>;

  constructor(
    componentId: string,
    connectionId: string | null,
    fields: Readonly<ConnectionDraftFields>
  ) {
    this.componentId = componentId;
    this.connectionId = connectionId;
    this.fields = fields;
  }

  get listens(): boolean {
    return this.fields.signal === null;
  }

  with(
    fields: Partial<ConnectionDraftFields>
  ): ConnectionDraft {
    return new ConnectionDraft(this.componentId, this.connectionId, {
      ...this.fields,
      ...fields
    });
  }

  toConnection(): SceneConnectionBodyJSON | null {
    const { signal, effect, once } = this.fields;
    const gameSignal = this.#gameSignal();
    const options = once ? { once } : {};
    if (effect === "emit") {
      return signal === null || gameSignal === null ?
        null :
        { signal, emit: gameSignal, ...options };
    }

    const receiver = this.#receiver(effect);
    if (receiver === null) {
      return null;
    }
    if (signal !== null) {
      return { signal, ...receiver, ...options };
    }

    return gameSignal === null ? null : { on: gameSignal, ...receiver, ...options };
  }

  #gameSignal(): Systems.SceneGameSignalFile | null {
    const { script, gameSignal } = this.fields;

    return script === null || gameSignal === "" ? null : {
      script: {
        id: script.id,
        kind: script.kind
      },
      name: gameSignal
    };
  }

  #receiver(
    effect: "method" | "action"
  ): Systems.SceneReceiverEffectFile | null {
    const { target, method, actor, action } = this.fields;
    if (effect === "action") {
      return actor === "" ? null : { actor, action };
    }

    return target === "" || method === "" ? null : { target, method };
  }
}
