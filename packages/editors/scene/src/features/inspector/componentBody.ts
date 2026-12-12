// Import Third-party Dependencies
import {
  html,
  type TemplateResult
} from "lit";
import type {
  AssetReferenceData,
  AssetType
} from "@jolly-pixel/asset";
import type {
  ComponentChange,
  JSONObject
} from "@jolly-pixel/asset.scene/client";
import type { LayerNames } from "@jolly-pixel/editor.host";
import type {
  ContentBounds,
  DeclaredProperty,
  ListItemAction
} from "@jolly-pixel/editor.host/scene";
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
  type InspectedField,
  type InspectedList
} from "../../components/ComponentInspection.ts";
import { UNKNOWN_COMPONENT_MESSAGE } from "../../components/SceneComponents.ts";
import type { SceneEditing } from "../../editing/SceneEditing.ts";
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
    ${renderAssetSlots(entry, components.assetSlots(entry.type), context)}
    ${inspection.rows.map((inspected) => {
      if (inspected.kind === "asset") {
        const { slot, label, type } = inspected.row;

        return renderAssetSlot(entry, slot, label, type, context);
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
    case "number":
      return numberField(row.label, Number(value), edit, {
        min: row.min,
        max: row.max,
        step: row.step,
        fallback
      });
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

function renderAssetSlots(
  entry: ComponentEntry,
  slots: Readonly<Record<string, AssetType<unknown>>>,
  context: ComponentBodyContext
): TemplateResult[] {
  return Object.entries(slots).map(([slot, type]) => renderAssetSlot(
    entry,
    slot,
    slot[0].toUpperCase() + slot.slice(1),
    type,
    context
  ));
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
