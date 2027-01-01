// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  type TemplateResult
} from "lit";
import { repeat } from "lit/directives/repeat.js";
import type {
  SceneConnectionBodyJSON,
  SceneConnectionView
} from "@jolly-pixel/asset.scene/client";
import { Systems } from "@jolly-pixel/ecs";
import { SubscriptionController } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/folder";
import "@jolly-pixel/ui/elements/message";

// Import Internal Dependencies
import "../../app/sceneIcons.ts";
import type { SceneEditing } from "../../editing/SceneEditing.ts";
import { ConnectionDraft } from "./ConnectionDraft.ts";
import type { ConnectionSubmitDetail } from "./ConnectionForm.ts";
import "./ConnectionForm.ts";
import {
  SignalTargets,
  signature,
  type IncomingConnection,
  type SignalComponent
} from "./SignalTargets.ts";

interface SignalSource {
  title: string;
  connections: readonly SceneConnectionView[];
  draft: ConnectionDraft;
}

interface ConnectionsBySource {
  heard: readonly SceneConnectionView[];
  emitted: ReadonlyMap<string, readonly SceneConnectionView[]>;
}

export class SignalsPanel extends LitElement {
  #editing = new SubscriptionController<SceneEditing>(this, (editing) => {
    const repaint = (): void => this.requestUpdate();

    return [
      editing.document.subscribe("change", repaint),
      editing.document.subscribe("reset", repaint),
      editing.access.subscribe(repaint),
      editing.selection.subscribe("change", repaint),
      editing.live.subscribe("actorsChange", repaint),
      editing.live.subscribe("assetsChange", repaint),
      editing.assetSlots.subscribe(repaint)
    ];
  });
  #draft: ConnectionDraft | null = null;

  static override styles = css`
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--jolly-row-gap, 4px);
      overflow: auto;
    }

    .signal,
    .connection {
      display: flex;
      align-items: center;
      gap: var(--jolly-space-1, 4px);
      min-height: 28px;
      padding-inline:
        var(--jolly-field-inset-start, var(--jolly-space-1, 4px))
        var(--jolly-field-inset-end, 0);
    }

    .signal .name {
      flex: 1;
      overflow: hidden;
      font-family: var(--jolly-font-mono, monospace);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .signal.game .name {
      color: var(--jolly-text-muted);
      font-family: inherit;
    }

    .connection {
      padding-inline-start: calc(
        var(--jolly-field-inset-start, var(--jolly-space-1, 4px)) + var(--jolly-space-2, 8px)
      );
      color: var(--jolly-text-muted);
    }

    .connection .target {
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .connection.broken .target,
    .missing {
      color: var(--jolly-warning, #fb3);
    }

    .badge {
      padding: 0 var(--jolly-space-1, 4px);
      border-radius: var(--jolly-radius-sm, 4px);
      background: var(--jolly-control-bg-muted);
      font-size: 11px;
    }
  `;

  attach(
    editing: SceneEditing
  ): void {
    this.#editing.attach(editing);
  }

  override render(): TemplateResult {
    const editing = this.#editing.current;
    const id = editing?.selection.primary ?? null;
    if (editing === null || id === null || editing.live.actorEntry(id) === null) {
      return html`<jolly-message>Select an actor to connect its signals.</jolly-message>`;
    }

    const targets = new SignalTargets(editing);
    const components = targets.emitters(id);
    const focusedId = editing.selection.focused?.componentId;
    const focused = components.filter(({ entry }) => entry.id === focusedId);
    const incoming = [...targets.incoming(id)];
    if (components.length === 0 && incoming.length === 0) {
      return html`
        <jolly-message>
          Nothing to connect: no component of this actor has a signal or a method.
          A script declares a signal with a public field, such as
          <code>readonly opened = new SignalEvent();</code>
        </jolly-message>
      `;
    }

    return html`
      ${repeat(
        focused.length === 0 ? components : focused,
        ({ entry }) => entry.id,
        (component) => this.#renderComponent(editing, component, targets, component.actorId !== id)
      )}
      ${incoming.length === 0 ? nothing : this.#renderIncoming(editing, incoming, targets)}
    `;
  }

  #renderComponent(
    editing: SceneEditing,
    component: SignalComponent,
    targets: SignalTargets,
    inner: boolean
  ): TemplateResult {
    const { entry, label, actorId, actorName, signals: declared } = component;
    const signals = declared?.signals ?? [];
    const { heard, emitted } = connectionsBySource(entry.connections ?? []);
    const undeclared = declared === null ? [] : [...emitted].filter(
      ([name]) => !signals.some(({ key }) => key === name)
    );

    return html`
      <jolly-folder
        label=${inner ? `${actorName} › ${label}` : label}
        storage-key=${`scene-signals:${entry.type}`}
        flush
      >
        ${declared === null ? html`<jolly-message>Loading signals…</jolly-message>` : nothing}
        ${signals.map((signal) => this.#renderSource(editing, component, targets, {
          title: signature(signal),
          connections: emitted.get(signal.key) ?? [],
          draft: ConnectionDraft.emitting(entry.id, signal.key)
        }))}
        ${undeclared.map(([name, connections]) => html`
          <div class="signal missing" title="The component no longer declares this signal.">
            <span class="name">${name}</span>
          </div>
          ${connections.map((connection) => this.#renderConnection(editing, component, connection, targets))}
        `)}
        ${this.#renderSource(editing, component, targets, {
          title: "On a game signal",
          connections: heard,
          draft: ConnectionDraft.listening(entry.id, actorId)
        })}
      </jolly-folder>
    `;
  }

  #renderSource(
    editing: SceneEditing,
    component: SignalComponent,
    targets: SignalTargets,
    { title, connections, draft }: SignalSource
  ): TemplateResult {
    const { componentId } = draft;
    const current = this.#draft;
    const drafting = current !== null &&
      current.connectionId === null &&
      current.componentId === componentId &&
      current.fields.signal === draft.fields.signal;

    return html`
      <div class=${draft.listens ? "signal game" : "signal"}>
        <span class="name" title=${title}>${title}</span>
        <jolly-button
          icon="plus"
          icon-only
          label="Connect"
          title=${draft.listens ? "React to a signal shared by the game" : "Connect this signal"}
          ?disabled=${!editing.access.can("signals", componentId)}
          @click=${() => this.#editDraft(draft)}
        ></jolly-button>
      </div>
      ${connections.map((connection) => this.#renderConnection(
        editing,
        component,
        connection,
        targets
      ))}
      ${drafting ? this.#renderDraft(editing, current, targets) : nothing}
    `;
  }

  #renderConnection(
    editing: SceneEditing,
    { entry: { id: componentId }, actorId }: SignalComponent,
    connection: SceneConnectionView,
    targets: SignalTargets
  ): TemplateResult {
    const draft = this.#draft;
    if (draft?.componentId === componentId && draft.connectionId === connection.id) {
      return this.#renderDraft(editing, draft, targets);
    }

    const problem = targets.problem(componentId, connection);
    const readOnly = !editing.access.can("signals", componentId);
    const { source, once } = Systems.SceneConnection.from(connection);
    const effect = targets.describe(componentId, connection);
    const text = source.kind === "game" ?
      `${targets.describeGameSignal(source.signal)} → ${effect}` :
      `→ ${effect}`;

    return html`
      <div
        class=${problem === null ? "connection" : "connection broken"}
        title=${problem ?? text}
      >
        <span class="target">${text}</span>
        ${once ? html`<span class="badge">once</span>` : nothing}
        <jolly-button
          icon="action-rename"
          icon-only
          label="Edit"
          title="Edit"
          ?disabled=${readOnly}
          @click=${() => this.#editDraft(ConnectionDraft.editing(componentId, actorId, connection))}
        ></jolly-button>
        <jolly-button
          icon="trash"
          icon-only
          label="Disconnect"
          title="Disconnect"
          ?disabled=${readOnly}
          @click=${() => editing.actions.disconnect(componentId, connection.id)}
        ></jolly-button>
      </div>
    `;
  }

  #renderIncoming(
    editing: SceneEditing,
    incoming: readonly IncomingConnection[],
    targets: SignalTargets
  ): TemplateResult {
    return html`
      <jolly-folder label="Called by" storage-key="scene-signals:incoming" flush>
        ${incoming.map(({ source: emitter, connection }) => {
          const { source, effect } = Systems.SceneConnection.from(connection);
          const signal = source.kind === "signal" ? source.name : "";
          const origin = `${emitter.actorName} › ${emitter.label}.${signal}`;
          const described = targets.describe(emitter.entry.id, connection);
          const received = effect.kind === "method" ? `${effect.method}()` : described;

          return html`
            <div class="connection incoming" title=${`${origin} → ${described}`}>
              <span class="target">${origin} → ${received}</span>
              <jolly-button
                icon="scene-hierarchy"
                icon-only
                label="Select"
                title=${`Select ${emitter.actorName}`}
                @click=${() => editing.selection.select([emitter.actorId])}
              ></jolly-button>
            </div>
          `;
        })}
      </jolly-folder>
    `;
  }

  #renderDraft(
    editing: SceneEditing,
    draft: ConnectionDraft,
    targets: SignalTargets
  ): TemplateResult {
    return html`
      <jolly-scene-connection-form
        .source=${{
          targets,
          assetSlots: editing.assetSlots
        }}
        .draft=${draft}
        @connection-cancel=${() => this.#editDraft(null)}
        @connection-submit=${({ detail }: CustomEvent<ConnectionSubmitDetail>) => this.#commit(
          editing,
          draft,
          detail.connection
        )}
      ></jolly-scene-connection-form>
    `;
  }

  #commit(
    editing: SceneEditing,
    { componentId, connectionId }: ConnectionDraft,
    connection: SceneConnectionBodyJSON
  ): void {
    const committed = connectionId === null ?
      editing.actions.connect(componentId, connection) !== null :
      editing.actions.reconnect(componentId, connectionId, connection);
    if (committed) {
      this.#editDraft(null);
    }
  }

  #editDraft(
    draft: ConnectionDraft | null
  ): void {
    this.#draft = draft;
    this.requestUpdate();
  }
}

function connectionsBySource(
  connections: readonly SceneConnectionView[]
): ConnectionsBySource {
  const heard: SceneConnectionView[] = [];
  const emitted = new Map<string, SceneConnectionView[]>();
  for (const connection of connections) {
    const { source } = Systems.SceneConnection.from(connection);
    if (source.kind === "game") {
      heard.push(connection);
    }
    else {
      emitted.set(source.name, [...emitted.get(source.name) ?? [], connection]);
    }
  }

  return {
    heard,
    emitted
  };
}

customElements.define("jolly-scene-signals", SignalsPanel);

declare global {
  interface HTMLElementTagNameMap {
    "jolly-scene-signals": SignalsPanel;
  }
}
