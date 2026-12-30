// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  type TemplateResult
} from "lit";
import type { DirectiveResult } from "lit/directive.js";
import { keyed } from "lit/directives/keyed.js";
import {
  ComponentChange,
  type AssetReferenceJSON,
  type SceneActorView,
  type SceneComponentView,
  type SceneTemplateReferenceJSON
} from "@jolly-pixel/asset.scene/client";
import type {
  ComponentFix,
  SceneComponentKind
} from "@jolly-pixel/asset.scene/contract";
import { Systems } from "@jolly-pixel/ecs";
import {
  SubscriptionController,
  type JollyChangeDetail,
  type Transform,
  type TransformChangeDetail
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/checkbox";
import "@jolly-pixel/ui/elements/folder";
import "@jolly-pixel/ui/elements/reference";
import "@jolly-pixel/ui/elements/show-more";
import "@jolly-pixel/ui/elements/text";
import "@jolly-pixel/ui/elements/transform";
import "@jolly-pixel/ui/elements/message";

// Import Internal Dependencies
import "../../app/sceneIcons.ts";
import type { ActorRole } from "../../editing/InstanceOverrides.ts";
import type { SceneEditing } from "../../editing/SceneEditing.ts";
import { renderComponentBody } from "./componentBody.ts";
import {
  renderHintsFolder,
  type RenderHintsTarget
} from "./renderHints.ts";
import { transformPatch } from "./transformPatch.ts";
import { layersField } from "./valueControls.ts";

type ChangeEvent<TValue> = CustomEvent<JollyChangeDetail<TValue>>;
type TransformEvent = CustomEvent<TransformChangeDetail>;
type TransformState = Transform["state"];

// CONSTANTS
const kEditableTransform: TransformState = {};
const kReadOnlyTransform: TransformState = {
  position: { readonly: true },
  rotation: { readonly: true },
  scale: { readonly: true }
};

export class InspectorPanel extends LitElement {
  #editing = new SubscriptionController<SceneEditing>(this, (editing) => {
    const repaint = (): void => this.requestUpdate();

    return [
      editing.document.subscribe("change", repaint),
      editing.document.subscribe("reset", repaint),
      editing.access.subscribe(repaint),
      editing.overrides.subscribe(repaint),
      editing.selection.subscribe("change", repaint),
      editing.draft.subscribe("change", repaint),
      editing.live.subscribe("actorsChange", repaint),
      editing.libraries.subscribe("change", repaint),
      editing.assetSlots.subscribe(repaint),
      editing.layerNames.subscribe("change", repaint)
    ];
  });

  static override styles = css`
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--jolly-row-gap, 4px);
      overflow: auto;

      --jolly-label-width: 12ch;
    }

    jolly-transform {
      --jolly-gutter-width: 0px;
    }

    .fix {
      align-self: start;
    }

    .unknown {
      margin: 0;
      overflow: auto;
      font-size: 11px;
      white-space: pre-wrap;
    }
  `;

  attach(
    editing: SceneEditing
  ): void {
    this.#editing.attach(editing);
  }

  override render(): TemplateResult | DirectiveResult {
    const editing = this.#editing.current;
    const id = editing?.selection.primary ?? null;
    const folder = id === null ? undefined : editing?.document.tree.folder(id);
    if (editing !== null && folder !== undefined) {
      return html`
        <jolly-message>
          Folders group actors in the editor only; the game sees only their rendering hints,
          which every actor inside inherits.
        </jolly-message>
        ${this.#renderHints(editing, folder)}
      `;
    }
    const actor = id === null || editing === null ?
      null :
      editing.live.actorEntry(id);
    if (editing === null || actor === null) {
      return html`<jolly-message>Select an actor or a component to inspect it.</jolly-message>`;
    }

    const { focused } = editing.selection;
    const entry = focused === null ?
      null :
      editing.live.componentEntry(focused.componentId);
    if (entry !== null) {
      return keyed(entry.id, this.#renderComponent(editing, actor.id, entry));
    }

    if (editing.document.tree.template(actor.id) !== undefined) {
      return this.#renderTemplateRoot(editing, actor);
    }

    const role = editing.overrides.role(actor.id);

    return html`
      ${this.#renderActor(editing, actor, role)}
      ${this.#renderTransform(editing, actor)}
      ${editing.document.tree.has(actor.id) ? this.#renderHints(editing, actor) : nothing}
    `;
  }

  #renderHints(
    editing: SceneEditing,
    target: RenderHintsTarget
  ): TemplateResult {
    return renderHintsFolder(target, {
      readOnly: !editing.access.can("hierarchy", target.id),
      commit: (render) => editing.actions.changeRender(target.id, render)
    });
  }

  #renderTemplateRoot(
    editing: SceneEditing,
    template: SceneActorView
  ): TemplateResult {
    const { access, actions, templates } = editing;
    const readOnly = !access.can("hierarchy", template.id);

    return html`
      <jolly-folder
        key="template"
        label=${template.name}
        storage-key="scene-inspector:template"
        flush
      >
        <jolly-text
          label="Name"
          .value=${template.name}
          ?readonly=${readOnly}
          @jolly-change=${(event: ChangeEvent<string>) => actions.rename(
            template.id,
            event.detail.value
          )}
        ></jolly-text>
        <jolly-checkbox
          label="Shared"
          title="Other scenes can place instances of this template"
          .value=${template.exported === true}
          ?readonly=${readOnly}
          @jolly-change=${(event: ChangeEvent<boolean>) => templates.changeExported(
            template.id,
            event.detail.value
          )}
        ></jolly-checkbox>
      </jolly-folder>
      <jolly-message>
        Every instance takes this template's components and children.
        Each instance has its own name and transform.
      </jolly-message>
      ${this.#renderHints(editing, template)}
    `;
  }

  #renderOverrideActions(
    editing: SceneEditing,
    id: string,
    role: ActorRole
  ): TemplateResult | typeof nothing {
    const { overrides } = editing;
    if (role === "own" || !overrides.actorOverridden(id)) {
      return nothing;
    }

    return html`
      ${role === "instance" ? html`
        <jolly-button
          slot="actions"
          icon="asset-export"
          icon-only
          label=${overrides.applyLabel(id)}
          title=${overrides.applyLabel(id)}
          ?disabled=${!overrides.canApplyToSource(id)}
          @click=${() => overrides.applyToSource(id)}
        ></jolly-button>
      ` : nothing}
      <jolly-button
        slot="actions"
        icon="revert"
        icon-only
        label="Revert overrides"
        title="Revert overrides"
        ?disabled=${!editing.access.can("instances")}
        @click=${() => overrides.revertActor(id)}
      ></jolly-button>
    `;
  }

  #renderActor(
    editing: SceneEditing,
    actor: SceneActorView,
    role: ActorRole
  ): TemplateResult {
    const { access, actions } = editing;
    const readOnly = !access.can("hierarchy", actor.id);

    return html`
      <jolly-folder
        key="actor"
        label=${actor.name}
        storage-key="scene-inspector:actor"
        flush
      >
        ${this.#renderOverrideActions(editing, actor.id, role)}
        <jolly-text
          label="Name"
          .value=${actor.name}
          ?readonly=${readOnly}
          @jolly-change=${(event: ChangeEvent<string>) => actions.rename(
            actor.id,
            event.detail.value
          )}
        ></jolly-text>
        <jolly-checkbox
          label="Visible"
          .value=${actor.visible}
          ?readonly=${readOnly}
          @jolly-change=${(event: ChangeEvent<boolean>) => actions.changeVisibility(
            actor.id,
            event.detail.value
          )}
        ></jolly-checkbox>
        ${layersField("Layers", Systems.readSceneLayers(actor).bits, {
          readOnly,
          commit: (bits) => actions.changeLayers(actor.id, bits)
        }, {
          names: editing.layerNames.names.names("render"),
          title: "Cameras draw the actor when their culling mask shares one of its layers"
        })}
        ${actor.prefab === undefined ? nothing : this.#renderPrefab(editing, actor.prefab)}
        ${actor.template === undefined ? nothing : this.#renderTemplate(editing, actor.template)}
      </jolly-folder>
    `;
  }

  #renderPrefab(
    editing: SceneEditing,
    prefab: AssetReferenceJSON
  ): TemplateResult {
    const { assetSlots } = editing;

    return html`
      <jolly-reference
        label="Scene"
        readonly
        .value=${prefab.id}
        .text=${assetSlots.name(prefab)}
        @jolly-open=${() => assetSlots.open?.(prefab)}
      ></jolly-reference>
    `;
  }

  #renderTemplate(
    editing: SceneEditing,
    reference: SceneTemplateReferenceJSON
  ): TemplateResult {
    const { assetSlots, libraries, templates } = editing;
    const found = libraries.find(reference);
    const { scene } = reference;
    const source = scene === undefined ? "" : ` (${assetSlots.name(scene)})`;

    return html`
      <jolly-reference
        label="Template"
        readonly
        .value=${reference.id}
        .text=${found === null ? "Missing template" : `${found.name}${source}`}
        @jolly-open=${() => templates.open(reference)}
      ></jolly-reference>
    `;
  }

  #renderTransform(
    { draft, access }: Pick<SceneEditing, "draft" | "access">,
    actor: SceneActorView
  ): TemplateResult {
    const transform = draft.transform(actor);
    const state = access.can("transforms", actor.id) ?
      kEditableTransform :
      kReadOnlyTransform;

    return html`
      <jolly-folder
        key="transform"
        label="Transform"
        storage-key="scene-inspector:transform"
        flush
      >
        <jolly-transform
          rotation-format="euler"
          label-position="top"
          .value=${transform}
          .state=${state}
          @jolly-input=${(event: TransformEvent) => draft.transforms.edit(
            actor.id,
            transformPatch(event.detail, transform)
          )}
          @jolly-change=${(event: TransformEvent) => draft.transforms.commit(
            actor.id,
            transformPatch(event.detail, transform)
          )}
        ></jolly-transform>
      </jolly-folder>
    `;
  }

  #renderComponent(
    editing: SceneEditing,
    ownerId: string,
    component: SceneComponentView
  ): TemplateResult {
    const { label } = editing.components.summary(component, editing.assetSlots);
    const problems = editing.components.problems(component, {
      assets: editing.assets,
      loadable: editing.assetSlots
    });

    return html`
      <jolly-folder
        key="component"
        label=${label}
        storage-key="scene-inspector:component"
        flush
      >
        ${this.#renderComponentAction(editing, component.id)}
        ${problems.map(({ message, fix }) => html`
          <jolly-message
            tone="warning"
            flush
          >${message}</jolly-message>
          ${fix === undefined ? nothing : this.#renderFix(editing, component.id, fix)}
        `)}
        ${this.#missingRequirements(editing, ownerId, component).map((missing) => html`
          <jolly-message
            tone="warning"
            flush
          >${label} requires the ${missing.label} component on this actor.</jolly-message>
        `)}
        <jolly-show-more storage-key=${`scene-inspector:more:${component.type}`}>
          ${renderComponentBody(component, ownerId, editing)}
        </jolly-show-more>
      </jolly-folder>
    `;
  }

  #renderFix(
    { access, draft }: SceneEditing,
    id: string,
    { label, data }: ComponentFix
  ): TemplateResult {
    return html`
      <jolly-button
        class="fix"
        ?disabled=${!access.can("components", id)}
        @click=${() => draft.components.commit(id, new ComponentChange({ data }))}
      >${label}</jolly-button>
    `;
  }

  #missingRequirements(
    { assets, components, live }: SceneEditing,
    ownerId: string,
    component: SceneComponentView
  ): SceneComponentKind[] {
    const actorComponents = [
      ...live.actorEntry(ownerId)?.components ?? [],
      ...live.instanceComponents(ownerId)
    ];

    return components.missingRequirements(
      component,
      actorComponents.map(({ type }) => type),
      assets
    );
  }

  #renderComponentAction(
    editing: SceneEditing,
    id: string
  ): TemplateResult | typeof nothing {
    const { actions, overrides } = editing;
    if (overrides.role(id) !== "inner") {
      return html`
        <jolly-button
          slot="actions"
          icon="trash"
          icon-only
          label="Remove component"
          title="Remove component"
          ?disabled=${!editing.access.can("components")}
          @click=${() => actions.removeComponent(id)}
        ></jolly-button>
      `;
    }

    return overrides.componentOverridden(id) ? html`
      <jolly-button
        slot="actions"
        icon="revert"
        icon-only
        label="Revert overrides"
        title="Revert overrides"
        ?disabled=${!editing.access.can("instances")}
        @click=${() => overrides.revertComponent(id)}
      ></jolly-button>
    ` : nothing;
  }
}

customElements.define("jolly-scene-inspector", InspectorPanel);

declare global {
  interface HTMLElementTagNameMap {
    "jolly-scene-inspector": InspectorPanel;
  }
}
