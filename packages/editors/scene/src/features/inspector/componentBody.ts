// Import Third-party Dependencies
import {
  html,
  nothing,
  type TemplateResult
} from "lit";
import type {
  AssetReferenceData,
  AssetType
} from "@jolly-pixel/asset";
import type {
  ComponentChange,
  JSONObject,
  SceneBindingJSON
} from "@jolly-pixel/asset.scene/client";
import type {
  ContentBounds,
  DeclaredProperty,
  ListItemAction
} from "@jolly-pixel/asset.scene/contract";
import type { LayerNames } from "@jolly-pixel/editor.host";
import { Systems } from "@jolly-pixel/ecs";
import type { JollyChangeDetail } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/folder";
import "@jolly-pixel/ui/elements/reference";
import "@jolly-pixel/ui/elements/select";
import "@jolly-pixel/ui/elements/separator";
import "@jolly-pixel/ui/elements/message";

// Import Internal Dependencies
import {
  ComponentInspection,
  type ComponentEntry,
  type InspectedBinding,
  type InspectedField,
  type InspectedList,
  type InspectedReference
} from "../../components/ComponentInspection.ts";
import { UNKNOWN_COMPONENT_MESSAGE } from "../../components/SceneComponents.ts";
import type { SceneEditing } from "../../editing/SceneEditing.ts";
import { ReferenceTargets } from "./ReferenceTargets.ts";
import "./ScriptPropertiesEditor.ts";
import type { ScriptPropertiesChangeDetail } from "./ScriptPropertiesEditor.ts";
import {
  checkboxField,
  colorField,
  layersField,
  numberField,
  textField,
  vectorField,
  type FieldEdit
} from "./valueControls.ts";

export type ComponentBodyContext = Pick<
  SceneEditing,
  | "access"
  | "actions"
  | "components"
  | "assetSlots"
  | "draft"
  | "assets"
  | "live"
  | "layerNames"
  | "document"
  | "isolation"
>;

interface ListEdit {
  readOnly: boolean;
  add: () => void;
  remove: (index: number) => void;
  apply: (index: number, action: ListItemAction) => void;
  field: (index: number, field: InspectedField) => TemplateResult;
}

type ChangeEvent<TValue> = CustomEvent<JollyChangeDetail<TValue>>;

export function renderComponentBody(
  stored: ComponentEntry,
  ownerId: string,
  context: ComponentBodyContext
): TemplateResult {
  const { draft, components } = context;
  const names = context.layerNames.names;
  const entry = draft.component(stored);
  const kind = components.find(entry.type);
  if (kind === undefined) {
    return html`
      <jolly-message flush>
        ${UNKNOWN_COMPONENT_MESSAGE}
      </jolly-message>
      <pre class="unknown">${JSON.stringify(entry.data, null, 2)}</pre>
    `;
  }

  const inspection = new ComponentInspection(entry, kind, context.assets);
  const targets = new ReferenceTargets(context);
  const readOnly = !context.access.can("components", entry.id);
  function preview(change: ComponentChange): void {
    draft.components.edit(entry.id, change);
  }
  function commit(change: ComponentChange): void {
    draft.components.commit(entry.id, change);
  }
  function bounds(): ContentBounds | null {
    return context.live.contentBounds(ownerId);
  }

  return html`
    ${Object.entries(components.assetSlots(entry.type)).map(([slot, type]) => renderAssetSlot(
      entry,
      slot,
      slot[0].toUpperCase() + slot.slice(1),
      type,
      context
    ))}
    ${inspection.rows.map((inspected) => {
      if (inspected.kind === "asset") {
        const { slot, label, type } = inspected.row;

        return renderAssetSlot(entry, slot, label, type, context);
      }

      if (inspected.kind === "binding") {
        return renderBinding(entry, inspected, context);
      }

      if (inspected.kind === "reference") {
        return renderReference(entry, inspected, targets, context);
      }

      if (inspected.kind === "list") {
        return renderList(inspected, {
          readOnly,
          add: () => commit(inspection.addItem(inspected, bounds())),
          remove: (index) => commit(inspection.removeItem(inspected, index)),
          apply: (index, action) => {
            const content = bounds();
            if (content !== null) {
              commit(inspection.applyAction(inspected, index, action, content));
            }
          },
          field: (index, field) => renderRow(field, {
            readOnly,
            preview: (next) => preview(inspection.editItem(inspected, index, field, next)),
            commit: (next) => commit(inspection.editItem(inspected, index, field, next))
          }, names)
        });
      }

      return renderRow(inspected, {
        readOnly,
        preview: (next) => preview(inspection.edit(inspected, next)),
        commit: (next) => commit(inspection.edit(inspected, next))
      }, names);
    })}
  `;
}

function renderList(
  list: InspectedList,
  edit: ListEdit
): TemplateResult {
  const { row, items } = list;

  return html`
    <jolly-separator label=${row.label}>
      <jolly-button
        slot="actions"
        icon="plus"
        icon-only
        label=${`Add ${row.itemLabel.toLowerCase()}`}
        title=${`Add ${row.itemLabel.toLowerCase()}`}
        ?disabled=${edit.readOnly}
        @click=${edit.add}
      ></jolly-button>
    </jolly-separator>
    ${items.map((fields, index) => html`
      <jolly-folder
        label=${`${row.itemLabel} ${index + 1}`}
        open
        flush
      >
        ${row.actions?.map((action) => html`
          <jolly-button
            slot="actions"
            icon=${action.icon}
            icon-only
            label=${`${action.label} (${row.itemLabel.toLowerCase()} ${index + 1})`}
            title=${action.label}
            ?disabled=${edit.readOnly}
            @click=${() => edit.apply(index, action)}
          ></jolly-button>
        `)}
        <jolly-button
          slot="actions"
          icon="trash"
          icon-only
          label=${`Remove ${row.itemLabel.toLowerCase()} ${index + 1}`}
          title=${`Remove ${row.itemLabel.toLowerCase()}`}
          ?disabled=${edit.readOnly}
          @click=${() => edit.remove(index)}
        ></jolly-button>
        ${fields.map((field) => edit.field(index, field))}
      </jolly-folder>
    `)}
  `;
}

function renderRow(
  inspected: InspectedField,
  edit: FieldEdit,
  names: LayerNames
): TemplateResult {
  const { row, value, fallback } = inspected;

  switch (row.control) {
    case "number": {
      const { auto } = row;
      if (auto === undefined) {
        return numberField(row.label, Number(value), edit, {
          min: row.min,
          max: row.max,
          step: row.step,
          fallback
        });
      }

      const automatic = value === auto.value;

      return html`
        ${checkboxField(auto.label, automatic, {
          ...edit,
          commit: (checked) => edit.commit(checked === true ? auto.value : row.min ?? 0)
        })}
        ${automatic ? nothing : numberField(row.label, Number(value), edit, {
          min: row.min,
          max: row.max,
          step: row.step
        })}
      `;
    }
    case "layers":
      return layersField(row.label, Number(value), edit, {
        names: names.names(row.set ?? "render"),
        count: row.count,
        columns: row.columns
      });
    case "boolean":
      return checkboxField(row.label, value === true, edit);
    case "color":
      return colorField(row.label, String(value), edit, fallback);
    case "choice":
      return html`
        <jolly-select
          label=${row.label}
          .options=${row.options}
          .value=${String(value)}
          ?readonly=${edit.readOnly}
          @jolly-change=${(event: ChangeEvent<string>) => edit.commit(event.detail.value)}
        ></jolly-select>
      `;
    case "vector":
      return vectorField(
        row.label,
        row.size ?? 3,
        Systems.isJSONObject(value) ? { ...value } : {},
        edit,
        {
          min: row.min,
          max: row.max,
          step: row.step,
          fallback
        }
      );
    case "text":
      return textField(row.label, String(value), edit, {
        parse: (text) => text.trim()
      });
    case "properties":
      return renderProperties(
        row.label,
        Systems.isJSONObject(value) ? value : {},
        row.declared ?? [],
        edit
      );
  }
}

function renderAssetSlot(
  entry: ComponentEntry,
  slot: string,
  label: string,
  type: AssetType<unknown>,
  context: ComponentBodyContext
): TemplateResult {
  const {
    access,
    assetSlots,
    actions,
    components
  } = context;
  const reference = entry.assets[slot] ?? null;
  function change(next: AssetReferenceData | null): void {
    actions.changeComponentAssets(
      entry.id,
      components.assetChange(entry, slot, next)
    );
  }
  async function pick(): Promise<void> {
    const picked = await assetSlots.pick(type, reference);
    if (picked !== null) {
      change(picked);
    }
  }
  function clear(event: ChangeEvent<string | null>): void {
    if (event.detail.value === null) {
      change(null);
    }
  }
  function open(): void {
    if (reference !== null) {
      assetSlots.open?.(reference);
    }
  }

  return html`
    <jolly-reference
      label=${label}
      .value=${reference?.id ?? null}
      .text=${reference === null ? "" : assetSlots.name(reference)}
      ?readonly=${!access.can("components", entry.id)}
      @jolly-browse=${pick}
      @jolly-change=${clear}
      @jolly-open=${open}
    ></jolly-reference>
  `;
}

function renderBinding(
  entry: ComponentEntry,
  { row, value }: InspectedBinding,
  context: ComponentBodyContext
): TemplateResult {
  const sources = new Map<string, SceneBindingJSON>();
  const options = [{ value: "", label: "None" }];
  for (const { id, component } of context.live.components()) {
    if (!Systems.providesScalarField(component)) {
      continue;
    }

    for (const [output, label] of Object.entries(component.fieldOutputs)) {
      const key = `${id}#${output}`;
      sources.set(key, {
        component: id,
        output
      });
      options.push({
        value: key,
        label: `${component.actor.name} / ${label}`
      });
    }
  }

  const target = value === null ? null : Systems.BindingTarget.from(value);
  const current = target === null ? "" : `${target.id}#${target.output ?? ""}`;
  if (current !== "" && !sources.has(current)) {
    options.push({
      value: current,
      label: "Missing source"
    });
  }

  return html`
    <jolly-select
      label=${row.label}
      .options=${options}
      .value=${current}
      ?readonly=${!context.access.can("components", entry.id)}
      @jolly-change=${(event: ChangeEvent<string>) => context.actions.changeComponentBindings(
        entry.id,
        { [row.slot]: sources.get(event.detail.value) ?? null }
      )}
    ></jolly-select>
  `;
}

function renderReference(
  entry: ComponentEntry,
  { row, value }: InspectedReference,
  targets: ReferenceTargets,
  context: ComponentBodyContext
): TemplateResult {
  const current = value === null ? "" : Systems.BindingTarget.from(value).id;
  function change(
    { detail: { value: id } }: ChangeEvent<string>
  ): void {
    const kind = row.component === undefined ? "actor" : "component";
    context.actions.changeComponentBindings(entry.id, {
      [row.slot]: id === "" ? null : new Systems.BindingTarget(kind, id).toFile()
    });
  }

  return html`
    <jolly-select
      label=${row.label}
      .options=${targets.options(row, value)}
      .value=${current}
      ?readonly=${!context.access.can("components", entry.id)}
      @jolly-change=${change}
    ></jolly-select>
  `;
}

function renderProperties(
  label: string,
  properties: Readonly<JSONObject>,
  declared: readonly DeclaredProperty[],
  edit: FieldEdit
): TemplateResult {
  function change(event: CustomEvent<ScriptPropertiesChangeDetail>): void {
    edit.commit(event.detail.properties);
  }

  return html`
    <jolly-separator label=${label}></jolly-separator>
    <jolly-scene-script-properties
      .properties=${properties}
      .declared=${declared}
      .readOnly=${edit.readOnly}
      @script-properties-change=${change}
    ></jolly-scene-script-properties>
  `;
}
