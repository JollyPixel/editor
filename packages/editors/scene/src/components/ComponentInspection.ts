// Import Third-party Dependencies
import {
  ComponentChange,
  type JSONObject,
  type JSONValue,
  type SceneBindingJSON,
  type SceneComponentJSON
} from "@jolly-pixel/asset.scene/client";
import {
  fitContent,
  jsonCopy,
  type AssetRow,
  type BindingRow,
  type ContentBounds,
  type FieldPath,
  type FieldRow,
  type FormRow,
  type ListItemAction,
  type ListRow,
  type ReferenceRow,
  type SceneComponentKind
} from "@jolly-pixel/asset.scene/contract";
import { Systems } from "@jolly-pixel/ecs";
import { is } from "@jolly-pixel/utils";

type ParsedData = object;

export interface InspectedField {
  kind: "field";
  row: FieldRow;
  value: unknown;
  fallback: unknown;
}

export interface InspectedList {
  kind: "list";
  row: ListRow;
  items: readonly (readonly InspectedField[])[];
}

export interface InspectedAsset {
  kind: "asset";
  row: AssetRow;
}

export interface InspectedBinding {
  kind: "binding";
  row: BindingRow;
  value: SceneBindingJSON | null;
}

export interface InspectedReference {
  kind: "reference";
  row: ReferenceRow;
  value: SceneBindingJSON | null;
}

export type InspectedRow =
  | InspectedField
  | InspectedList
  | InspectedAsset
  | InspectedBinding
  | InspectedReference;

export type ComponentEntry = Pick<
  SceneComponentJSON,
  "id" | "type" | "data" | "assets" | "bindings"
>;

export class ComponentInspection {
  readonly rows: readonly InspectedRow[];

  #stored: Readonly<JSONObject>;
  #data: ParsedData;

  constructor(
    entry: ComponentEntry,
    kind: SceneComponentKind,
    resolver: Systems.ComponentAssetResolver
  ) {
    const data: ParsedData = kind.definition.parse(entry.data);
    const rows = kind.form(data, new Systems.ComponentAssets(
      kind.definition.assets ?? {},
      entry.assets,
      resolver
    ));
    const defaults: ParsedData = kind.definition.parse(
      variantsSource(data, rows)
    );

    this.#stored = entry.data;
    this.#data = data;
    this.rows = rows.flatMap((row): InspectedRow[] => {
      if (row.control !== "binding" && row.control !== "reference") {
        return [inspectRow(row, data, defaults)];
      }

      const value = entry.bindings?.[row.slot] ?? null;
      if (row.control === "reference") {
        return [
          {
            kind: "reference",
            row,
            value
          }
        ];
      }

      return [
        {
          kind: "binding",
          row,
          value
        },
        ...(value === null ? row.unbound : []).map(
          (unbound) => inspectRow(unbound, data, defaults)
        )
      ];
    });
  }

  edit(
    inspected: InspectedField,
    next: JSONValue
  ): ComponentChange {
    const { row, fallback } = inspected;
    const [key, nested] = row.path;
    if (nested === undefined) {
      return next === fallback ?
        new ComponentChange({ unset: [key] }) :
        new ComponentChange({ data: { [key]: next } });
    }

    return new ComponentChange({
      data: {
        [key]: patchNested(this.#storedObject(key), row, nested, next)
      }
    });
  }

  editItem(
    list: InspectedList,
    index: number,
    inspected: InspectedField,
    next: JSONValue
  ): ComponentChange {
    return this.#writeItems(list, (items) => items.map(
      (item, position) => (position === index ?
        patchField(item, inspected.row, next) :
        item)
    ));
  }

  addItem(
    list: InspectedList,
    bounds: Readonly<ContentBounds> | null
  ): ComponentChange {
    return this.#writeItems(
      list,
      (items) => [...items, fitContent(list.row.seed, bounds)]
    );
  }

  applyAction(
    list: InspectedList,
    index: number,
    action: ListItemAction,
    bounds: Readonly<ContentBounds>
  ): ComponentChange {
    return this.#writeItems(list, (items) => items.map(
      (item, position) => (position === index ?
        jsonCopy(action.apply(item, bounds)) :
        item)
    ));
  }

  removeItem(
    list: InspectedList,
    index: number
  ): ComponentChange {
    return this.#writeItems(
      list,
      (items) => items.filter((_, position) => position !== index)
    );
  }

  #writeItems(
    list: InspectedList,
    update: (items: JSONObject[]) => JSONObject[]
  ): ComponentChange {
    const [key] = list.row.path;

    return new ComponentChange({
      data: {
        [key]: update(readItems(this.#data, list.row))
      }
    });
  }

  #storedObject(
    key: string
  ): JSONObject {
    const value = this.#stored[key];

    return Systems.isJSONObject(value) ? { ...value } : {};
  }
}

function readItems(
  data: ParsedData,
  row: ListRow
): JSONObject[] {
  const value = readField(data, row.path);

  return Array.isArray(value) ?
    value.filter(Systems.isJSONObject).map((item) => structuredClone(item)) :
    [];
}

function inspectRow(
  row: Exclude<FormRow, BindingRow | ReferenceRow>,
  data: ParsedData,
  defaults: ParsedData
): InspectedRow {
  if (row.control === "asset") {
    return {
      kind: "asset",
      row
    };
  }
  if (row.control !== "list") {
    return inspectField(row, data, defaults);
  }

  const defaultItems = readItems(defaults, row);

  return {
    kind: "list",
    row,
    items: readItems(data, row).map((item, index) => row.rows(item).map(
      (itemRow) => inspectField(itemRow, item, defaultItems[index] ?? {})
    ))
  };
}

function inspectField(
  row: FieldRow,
  data: ParsedData,
  defaults: ParsedData
): InspectedField {
  return {
    kind: "field",
    row,
    value: readField(data, row.path) ?? row.fallback,
    fallback: readField(defaults, row.path) ?? row.fallback
  };
}

function patchField(
  item: Readonly<JSONObject>,
  row: FieldRow,
  next: JSONValue
): JSONObject {
  const [key, nested] = row.path;
  if (nested === undefined) {
    return {
      ...item,
      [key]: next
    };
  }

  const parent = item[key];

  return {
    ...item,
    [key]: patchNested(
      Systems.isJSONObject(parent) ? parent : {},
      row,
      nested,
      next
    )
  };
}

function patchNested(
  parent: Readonly<JSONObject>,
  row: FieldRow,
  nested: string,
  next: JSONValue
): JSONObject {
  const base = row.control === "choice" && row.resets === true ? {} : parent;

  return {
    ...base,
    [nested]: next
  };
}

function variantsSource(
  data: ParsedData,
  rows: readonly FormRow[]
): JSONObject {
  let source: JSONObject = {};
  for (const row of rows) {
    if (
      row.control === "asset" ||
      row.control === "binding" ||
      row.control === "reference"
    ) {
      continue;
    }
    if (row.control === "list") {
      source[row.path[0]] = readItems(data, row).map(
        (item) => variantsSource(item, row.rows(item))
      );
      continue;
    }

    const value = readField(data, row.path);
    if (
      row.control === "choice" &&
      row.resets === true &&
      typeof value === "string"
    ) {
      source = patchField(source, row, value);
    }
  }

  return source;
}

function readField(
  data: ParsedData,
  path: FieldPath
): unknown {
  const [key, nested] = path;
  const value = ownField(data, key);
  if (nested === undefined) {
    return value;
  }

  return is.object(value) ? ownField(value, nested) : undefined;
}

function ownField(
  data: object,
  key: string
): unknown {
  return Object.hasOwn(data, key) ? Reflect.get(data, key) : undefined;
}
