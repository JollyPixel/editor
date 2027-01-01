// Import Third-party Dependencies
import type { AssetType } from "@jolly-pixel/asset";
import type {
  ScenePropertyType,
  Systems
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import type {
  ContentBounds,
  ContentFit
} from "./ContentFit.ts";

type DataKey<TData> = TData extends object ? keyof TData & string : never;
type DataField<TData, TKey extends string> = TData extends object ?
  TKey extends keyof TData ? NonNullable<TData[TKey]> : never :
  never;

type NestedPath<TData> = {
  [TKey in DataKey<TData>]: readonly [TKey, DataKey<DataField<TData, TKey>>];
}[DataKey<TData>];

type ListKey<TData> = {
  [TKey in DataKey<TData>]: DataField<TData, TKey> extends readonly unknown[] ?
    TKey :
    never;
}[DataKey<TData>];
type ListItem<TData, TKey extends string> =
  DataField<TData, TKey> extends readonly (infer TItem)[] ? TItem : never;

export type FieldPath<TData = unknown> = unknown extends TData ?
  readonly [string] | readonly [string, string] :
  readonly [DataKey<TData>] | NestedPath<TData>;

export interface ChoiceOption {
  value: string;
  label: string;
}

interface RowBase<TData> {
  path: FieldPath<TData>;
  label: string;
  /**
   * Value shown, and used as the default, while the data has none.
   */
  fallback?: Systems.JSONValue;
}

export interface NumberRow<TData = unknown> extends RowBase<TData> {
  control: "number";
  min?: number;
  max?: number;
  step?: number;
  auto?: ChoiceOption;
}

export interface BooleanRow<TData = unknown> extends RowBase<TData> {
  control: "boolean";
}

export interface ColorRow<TData = unknown> extends RowBase<TData> {
  control: "color";
}

export interface ChoiceRow<TData = unknown> extends RowBase<TData> {
  control: "choice";
  options: readonly ChoiceOption[];
  resets?: boolean;
}

export interface TextRow<TData = unknown> extends RowBase<TData> {
  control: "text";
}

export interface DeclaredProperty {
  key: string;
  type: ScenePropertyType;
  gizmo?: "point";
  label: string;
  description: string;
  default: Systems.JSONValue | null;
}

export interface PropertiesRow<TData = unknown> extends RowBase<TData> {
  control: "properties";
  /**
   * Properties the component declares. They show first, with a fixed key
   * and type, and fall back to their default. Leave it out while they are
   * unknown, so no stored property is marked as undeclared.
   */
  declared?: readonly DeclaredProperty[];
}

export interface VectorRow<TData = unknown> extends RowBase<TData> {
  control: "vector";
  /**
   * Name of the point a row of a `list` item places in the viewport, unique
   * in the list.
   */
  point?: string;
  /**
   * Number of components, read and written as `x`, `y`, `z` and `w`.
   * @default 3
   */
  size?: 2 | 3 | 4;
  min?: number;
  max?: number;
  step?: number;
}

export interface LayersGrid {
  /**
   * Project layer names the cells show.
   * @default "render"
   */
  set?: "render" | "collision";
  /**
   * Cells shown, for layers 0 to `count - 1`.
   * @default 20
   */
  count?: number;
  /**
   * Cells on each row of a two-row block.
   * @default 5
   */
  columns?: number;
}

export interface LayersRow<TData = unknown> extends RowBase<TData>, LayersGrid {
  control: "layers";
}

export type FieldRow<TData = unknown> =
  | NumberRow<TData>
  | LayersRow<TData>
  | BooleanRow<TData>
  | ColorRow<TData>
  | ChoiceRow<TData>
  | TextRow<TData>
  | VectorRow<TData>
  | PropertiesRow<TData>;

export interface ListItemAction<TItem = unknown> {
  /**
   * Name of a registered `@jolly-pixel/ui` icon.
   */
  icon: string;
  label: string;
  apply(
    item: TItem,
    bounds: Readonly<ContentBounds>
  ): TItem;
}

export interface ListItems<TItem = unknown> {
  /**
   * Title of each item, numbered from 1.
   */
  itemLabel: string;
  /**
   * Data of an added item.
   */
  seed: Systems.JSONObject | ContentFit<TItem>;
  rows(item: TItem): readonly FieldRow<TItem>[];
  /**
   * Buttons in the header of each item.
   */
  actions?: readonly ListItemAction<TItem>[];
}

export interface ListRow extends ListItems {
  control: "list";
  path: readonly [string];
  label: string;
}

export interface AssetRow {
  control: "asset";
  /**
   * Key of the component `assets` map the picked reference is stored under.
   */
  slot: string;
  label: string;
  type: AssetType<unknown>;
}

export interface BindingRow<TData = unknown> {
  control: "binding";
  /**
   * Key of the component `bindings` map the picked source is stored under.
   */
  slot: string;
  label: string;
  /**
   * Rows shown while nothing is bound.
   */
  unbound: readonly (FieldRow<TData> | AssetRow)[];
}

export interface ReferenceRow {
  control: "reference";
  slot: string;
  label: string;
  component?: string;
}

export type FormRow<TData = unknown> =
  | FieldRow<TData>
  | ListRow
  | AssetRow
  | BindingRow<TData>
  | ReferenceRow;

export type ComponentForm<
  TData,
  TAssets extends Systems.ComponentAssetValues = Systems.ComponentAssetValues
> = (
  data: TData,
  assets: Systems.ComponentAssets<TAssets>
) => FormRow<TData>[];

export type NumberBounds = Pick<NumberRow, "min" | "max" | "step">;
export type NumberOptions = NumberBounds & Pick<NumberRow, "auto">;

export class FormRows<TData> {
  number(
    path: FieldPath<TData>,
    label: string,
    options: NumberOptions = {}
  ): NumberRow<TData> {
    return {
      control: "number",
      path,
      label,
      ...options
    };
  }

  layers(
    path: FieldPath<TData>,
    label: string,
    grid: LayersGrid = {}
  ): LayersRow<TData> {
    return {
      control: "layers",
      path,
      label,
      ...grid
    };
  }

  boolean(
    path: FieldPath<TData>,
    label: string
  ): BooleanRow<TData> {
    return {
      control: "boolean",
      path,
      label
    };
  }

  color(
    path: FieldPath<TData>,
    label: string
  ): ColorRow<TData> {
    return {
      control: "color",
      path,
      label
    };
  }

  choice(
    path: FieldPath<TData>,
    label: string,
    options: readonly ChoiceOption[]
  ): ChoiceRow<TData> {
    return {
      control: "choice",
      path,
      label,
      options
    };
  }

  vector(
    path: FieldPath<TData>,
    label: string,
    bounds: NumberBounds = {}
  ): VectorRow<TData> {
    return {
      control: "vector",
      path,
      label,
      ...bounds
    };
  }

  asset(
    slot: string,
    label: string,
    type: AssetType<unknown>
  ): AssetRow {
    return {
      control: "asset",
      slot,
      label,
      type
    };
  }

  binding(
    slot: string,
    label: string,
    unbound: readonly (FieldRow<TData> | AssetRow)[] = []
  ): BindingRow<TData> {
    return {
      control: "binding",
      slot,
      label,
      unbound
    };
  }

  list<TKey extends ListKey<TData>>(
    key: TKey,
    label: string,
    list: ListItems<ListItem<TData, TKey>>
  ): ListRow {
    return {
      control: "list",
      path: [key],
      label,
      ...list
    };
  }
}
