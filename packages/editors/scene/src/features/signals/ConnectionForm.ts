// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  type TemplateResult
} from "lit";
import type { SceneConnectionBodyJSON } from "@jolly-pixel/asset.scene/client";
import {
  SCRIPT_MODULE_ASSET,
  Systems
} from "@jolly-pixel/ecs";
import type {
  JollyChangeDetail,
  JollyOption
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/checkbox";
import "@jolly-pixel/ui/elements/message";
import "@jolly-pixel/ui/elements/reference";
import "@jolly-pixel/ui/elements/select";

// Import Internal Dependencies
import type { SceneAssetSlots } from "../../editing/SceneEditing.ts";
import type {
  ConnectionDraft,
  ConnectionEffect
} from "./ConnectionDraft.ts";
import {
  ACTOR_ACTION_LABELS,
  type SignalTargets
} from "./SignalTargets.ts";

type ChangeEvent<TValue> = CustomEvent<JollyChangeDetail<TValue>>;

export interface ConnectionSubmitDetail {
  connection: SceneConnectionBodyJSON;
}

export interface ConnectionFormSource {
  targets: SignalTargets;
  assetSlots: Pick<SceneAssetSlots, "name" | "pick" | "open">;
}

// CONSTANTS
const kSubmitEvent = "connection-submit";
const kCancelEvent = "connection-cancel";
const kNoComponent: JollyOption<string> = {
  value: "",
  label: "Pick a component"
};
const kNoMethod: JollyOption<string> = {
  value: "",
  label: "Pick a method"
};
const kNoActor: JollyOption<string> = {
  value: "",
  label: "Pick an actor"
};
const kNoSignal: JollyOption<string> = {
  value: "",
  label: "Pick a signal"
};
const kSignalEffects: JollyOption<ConnectionEffect>[] = [
  {
    value: "method",
    label: "Call a method"
  },
  {
    value: "action",
    label: "Change an actor"
  },
  {
    value: "emit",
    label: "Emit a game signal"
  }
];
const kListenEffects: JollyOption<ConnectionEffect>[] = [
  {
    value: "method",
    label: "Call a method"
  },
  {
    value: "action",
    label: "Change this actor"
  }
];
const kActions = Systems.SCENE_ACTOR_ACTIONS.map((action) => {
  return {
    value: action,
    label: ACTOR_ACTION_LABELS[action]
  };
});

export class ConnectionForm extends LitElement {
  #source: ConnectionFormSource | null = null;
  #initial: ConnectionDraft | null = null;
  #draft: ConnectionDraft | null = null;

  static override styles = css`
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--jolly-row-gap, 4px);
      padding-inline:
        calc(var(--jolly-field-inset-start, var(--jolly-space-1, 4px)) + var(--jolly-space-2, 8px))
        var(--jolly-field-inset-end, 0);
    }

    .actions {
      display: flex;
      justify-content: flex-end;
      gap: var(--jolly-space-1, 4px);
    }
  `;

  set source(
    source: ConnectionFormSource
  ) {
    this.#source = source;
    this.requestUpdate();
  }

  set draft(
    draft: ConnectionDraft
  ) {
    if (draft !== this.#initial) {
      this.#initial = draft;
      this.#edit(draft);
    }
  }

  override render(): TemplateResult | typeof nothing {
    const source = this.#source;
    const draft = this.#draft;
    if (source === null || draft === null) {
      return nothing;
    }

    const { fields, listens } = draft;
    const connection = draft.toConnection();
    const problem = connection === null ?
      null :
      source.targets.problem(draft.componentId, connection);

    return html`
      ${listens ? this.#renderGameSignal(source, draft) : nothing}
      ${this.#renderSelect(
        "Do",
        listens ? kListenEffects : kSignalEffects,
        fields.effect,
        (effect) => draft.with({ effect })
      )}
      ${this.#renderEffect(source, draft)}
      <jolly-checkbox
        label="Once"
        .value=${fields.once}
        @jolly-change=${(event: ChangeEvent<boolean>) => this.#edit(draft.with({
          once: event.detail.value
        }))}
      ></jolly-checkbox>
      ${problem === null ? nothing : html`<jolly-message tone="warning">${problem}</jolly-message>`}
      <div class="actions">
        <jolly-button @click=${() => this.dispatchEvent(new CustomEvent(kCancelEvent))}>Cancel</jolly-button>
        <jolly-button
          variant="accent"
          .disabled=${connection === null}
          @click=${() => connection !== null && this.#submit(connection)}
        >${draft.connectionId === null ? "Connect" : "Save"}</jolly-button>
      </div>
    `;
  }

  #renderEffect(
    source: ConnectionFormSource,
    draft: ConnectionDraft
  ): TemplateResult {
    switch (draft.fields.effect) {
      case "method":
        return this.#renderMethod(source, draft);
      case "action":
        return this.#renderAction(source, draft);
      default:
        return this.#renderGameSignal(source, draft);
    }
  }

  #renderMethod(
    { targets }: ConnectionFormSource,
    draft: ConnectionDraft
  ): TemplateResult {
    const { fields, listens } = draft;
    const components = targets.componentOptions();
    const methods = targets.methodOptions(fields.target);
    if (listens ? methods.length === 0 : components.length === 0) {
      return html`
        <jolly-message>
          ${listens ? "This component" : "No component of the scene"}
          has ${listens ? "no" : "a"} method to call.
          Add a public one to a script, such as <code>open() {}</code>:
          awake, start, update, fixedUpdate and onDestroy do not count.
        </jolly-message>
      `;
    }

    return html`
      ${listens ? nothing : this.#renderSelect(
        "Target",
        [kNoComponent, ...components],
        fields.target,
        (target) => draft.with({
          target,
          method: targets.methodOptions(target)[0]?.value ?? ""
        })
      )}
      ${this.#renderSelect(
        "Method",
        [kNoMethod, ...methods],
        fields.method,
        (method) => draft.with({ method })
      )}
    `;
  }

  #renderAction(
    { targets }: ConnectionFormSource,
    draft: ConnectionDraft
  ): TemplateResult {
    const { fields, listens } = draft;

    return html`
      ${listens ? nothing : this.#renderSelect(
        "Actor",
        [kNoActor, ...targets.actorOptions()],
        fields.actor,
        (actor) => draft.with({ actor })
      )}
      ${this.#renderSelect(
        "Action",
        kActions,
        fields.action,
        (action) => draft.with({ action })
      )}
    `;
  }

  #renderGameSignal(
    { targets, assetSlots }: ConnectionFormSource,
    draft: ConnectionDraft
  ): TemplateResult {
    const { script, gameSignal } = draft.fields;
    const signals = script === null ? [] : targets.gameSignalOptions(script);

    return html`
      <jolly-reference
        label="Script"
        .value=${script?.id ?? null}
        .text=${script === null ? "" : assetSlots.name(script)}
        @jolly-browse=${() => this.#pickScript(assetSlots, draft)}
        @jolly-change=${() => this.#edit(draft.with({
          script: null,
          gameSignal: ""
        }))}
        @jolly-open=${() => script !== null && assetSlots.open?.(script)}
      ></jolly-reference>
      ${script !== null && signals.length === 0 ? html`
        <jolly-message>
          This script exports no signal. Add one, such as
          <code>export const alarmRaised = new SignalEvent();</code>
        </jolly-message>
      ` : this.#renderSelect(
        "Signal",
        [kNoSignal, ...signals],
        gameSignal,
        (name) => draft.with({ gameSignal: name })
      )}
    `;
  }

  #renderSelect<TValue extends string>(
    label: string,
    options: readonly JollyOption<TValue>[],
    value: TValue,
    change: (value: TValue) => ConnectionDraft
  ): TemplateResult {
    return html`
      <jolly-select
        label=${label}
        .options=${options}
        .value=${value}
        @jolly-change=${(event: ChangeEvent<TValue>) => this.#edit(change(event.detail.value))}
      ></jolly-select>
    `;
  }

  async #pickScript(
    assetSlots: ConnectionFormSource["assetSlots"],
    draft: ConnectionDraft
  ): Promise<void> {
    const script = await assetSlots.pick(SCRIPT_MODULE_ASSET, draft.fields.script);
    if (script !== null && this.#draft === draft) {
      this.#edit(draft.with({
        script,
        gameSignal: ""
      }));
    }
  }

  #submit(
    connection: SceneConnectionBodyJSON
  ): void {
    this.dispatchEvent(new CustomEvent<ConnectionSubmitDetail>(kSubmitEvent, {
      detail: { connection }
    }));
  }

  #edit(
    draft: ConnectionDraft
  ): void {
    this.#draft = draft;
    this.requestUpdate();
  }
}

customElements.define("jolly-scene-connection-form", ConnectionForm);

declare global {
  interface HTMLElementTagNameMap {
    "jolly-scene-connection-form": ConnectionForm;
  }
}
