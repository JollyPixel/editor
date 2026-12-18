// Import Internal Dependencies
import {
  definedValues,
  FieldEdit,
  keysIn
} from "./FieldEdit.ts";
import type {
  JSONObject,
  SceneActorJSON,
  SceneActorOverrideJSON,
  SceneCommand,
  SceneComponentOverrideJSON,
  SceneOverridesJSON,
  SceneOverridesView,
  SceneTransformJSON
} from "../types.ts";

export type ActorOverriddenCommand = Extract<SceneCommand, { action: "actor-overridden"; }>;
export type ComponentOverriddenCommand = Extract<SceneCommand, { action: "component-overridden"; }>;
export type OverrideCommand = ActorOverriddenCommand | ComponentOverriddenCommand;
export type OverrideGroup = keyof SceneOverridesJSON;
export type ActorOverrideFields =
  Required<Pick<SceneActorJSON, "name" | "visible" | "layers">> & SceneTransformJSON;

export interface OverrideEdit {
  readonly group: OverrideGroup;
  readonly contradicts: boolean;
  fields(): string[];
  applyTo(overrides: SceneOverridesJSON, path: string): SceneOverridesJSON;
  revert(overrides: SceneOverridesJSON, path: string): OverrideEdit;
  toCommand(id: string, path: string): OverrideCommand;
}

export interface OverrideGroupEdits {
  paths(overrides: SceneOverridesView | undefined): string[];
  clearing(overrides: SceneOverridesView | undefined, path: string): OverrideEdit;
  value(
    overrides: SceneOverridesView | undefined,
    path: string,
    field: string
  ): unknown;
}

type ComponentAssets = NonNullable<SceneComponentOverrideJSON["assets"]>;
type ComponentBindings = NonNullable<SceneComponentOverrideJSON["bindings"]>;
type ActorOverrideView = NonNullable<SceneOverridesView["actors"]>[string];

export class ActorEdit implements OverrideEdit {
  static from(
    command: ActorOverriddenCommand
  ): ActorEdit {
    return new ActorEdit(new FieldEdit(ActorEdit.#fields(command.set), command.unset));
  }

  static paths(
    overrides: SceneOverridesView | undefined
  ): string[] {
    return Object.keys(overrides?.actors ?? {});
  }

  static clearing(
    overrides: SceneOverridesView | undefined,
    path: string
  ): ActorEdit {
    return new ActorEdit(new FieldEdit({}, keysIn(ActorEdit.#fields(entryIn(overrides?.actors, path)))));
  }

  static value(
    overrides: SceneOverridesView | undefined,
    path: string,
    field: string
  ): unknown {
    return new Map<string, unknown>(
      Object.entries(ActorEdit.#fields(entryIn(overrides?.actors, path)))
    ).get(field);
  }

  static #fields(
    entry: ActorOverrideView | undefined
  ): Partial<ActorOverrideFields> {
    const { transform, ...fields } = entry ?? {};

    return {
      ...fields,
      ...transform
    };
  }

  static #entry(
    fields: Partial<ActorOverrideFields>
  ): SceneActorOverrideJSON | undefined {
    const {
      name,
      visible,
      layers,
      ...transform
    } = fields;
    const entry: SceneActorOverrideJSON = {
      ...name === undefined ? {} : { name },
      ...visible === undefined ? {} : { visible },
      ...layers === undefined ? {} : { layers },
      ...hasKeys(transform) ? { transform } : {}
    };

    return hasKeys(entry) ? entry : undefined;
  }

  readonly group = "actors";
  readonly #edit: FieldEdit<ActorOverrideFields>;

  constructor(
    edit: FieldEdit<ActorOverrideFields>
  ) {
    this.#edit = edit;
  }

  get contradicts(): boolean {
    return this.#edit.contradicts;
  }

  fields(): string[] {
    return this.#edit.fields();
  }

  applyTo(
    overrides: SceneOverridesJSON,
    path: string
  ): SceneOverridesJSON {
    const current = ActorEdit.#fields(entryIn(overrides.actors, path));

    return {
      ...overrides,
      actors: withEntry(overrides.actors, path, ActorEdit.#entry(this.#edit.applyTo(current)))
    };
  }

  revert(
    overrides: SceneOverridesJSON,
    path: string
  ): ActorEdit {
    return new ActorEdit(this.#edit.revert(ActorEdit.#fields(entryIn(overrides.actors, path))));
  }

  toCommand(
    id: string,
    path: string
  ): ActorOverriddenCommand {
    const set = ActorEdit.#entry(this.#edit.set);
    const { unset } = this.#edit;

    return {
      action: "actor-overridden",
      id,
      path,
      ...set === undefined ? {} : { set },
      ...unset.length === 0 ? {} : { unset: [...unset] }
    };
  }
}

export class ComponentEdit implements OverrideEdit {
  static from(
    command: ComponentOverriddenCommand
  ): ComponentEdit {
    return new ComponentEdit(
      new FieldEdit(command.set?.data, command.unset?.data),
      new FieldEdit(command.set?.assets, command.unset?.assets),
      new FieldEdit(command.set?.bindings, command.unset?.bindings)
    );
  }

  static paths(
    overrides: SceneOverridesView | undefined
  ): string[] {
    return Object.keys(overrides?.components ?? {});
  }

  static clearing(
    overrides: SceneOverridesView | undefined,
    path: string
  ): ComponentEdit {
    const entry = entryIn(overrides?.components, path);

    return new ComponentEdit(
      new FieldEdit({}, keysIn(entry?.data ?? {})),
      new FieldEdit({}, keysIn(entry?.assets ?? {})),
      new FieldEdit({}, keysIn(entry?.bindings ?? {}))
    );
  }

  static value(
    overrides: SceneOverridesView | undefined,
    path: string,
    field: string
  ): unknown {
    const entry = entryIn(overrides?.components, path);
    const dot = field.indexOf(".");
    const key = field.slice(dot + 1);
    const values = new Map([
      ["data", entry?.data],
      ["assets", entry?.assets],
      ["bindings", entry?.bindings]
    ]).get(field.slice(0, dot));

    return values !== undefined && Object.hasOwn(values, key) ? values[key] : undefined;
  }

  static #entry(
    data: Partial<JSONObject>,
    assets: Partial<ComponentAssets>,
    bindings: Partial<ComponentBindings>
  ): SceneComponentOverrideJSON | undefined {
    const entry: SceneComponentOverrideJSON = {
      ...hasKeys(data) ? { data: definedValues(data) } : {},
      ...hasKeys(assets) ? { assets: definedValues(assets) } : {},
      ...hasKeys(bindings) ? { bindings: definedValues(bindings) } : {}
    };

    return hasKeys(entry) ? entry : undefined;
  }

  readonly group = "components";
  readonly #data: FieldEdit<JSONObject>;
  readonly #assets: FieldEdit<ComponentAssets>;
  readonly #bindings: FieldEdit<ComponentBindings>;

  constructor(
    data: FieldEdit<JSONObject>,
    assets: FieldEdit<ComponentAssets>,
    bindings: FieldEdit<ComponentBindings>
  ) {
    this.#data = data;
    this.#assets = assets;
    this.#bindings = bindings;
  }

  get contradicts(): boolean {
    return this.#data.contradicts ||
      this.#assets.contradicts ||
      this.#bindings.contradicts;
  }

  fields(): string[] {
    return [
      ...this.#data.fields().map((key) => `data.${key}`),
      ...this.#assets.fields().map((key) => `assets.${key}`),
      ...this.#bindings.fields().map((key) => `bindings.${key}`)
    ];
  }

  applyTo(
    overrides: SceneOverridesJSON,
    path: string
  ): SceneOverridesJSON {
    const entry = entryIn(overrides.components, path);
    const next = ComponentEdit.#entry(
      this.#data.applyTo(entry?.data ?? {}),
      this.#assets.applyTo(entry?.assets ?? {}),
      this.#bindings.applyTo(entry?.bindings ?? {})
    );

    return {
      ...overrides,
      components: withEntry(overrides.components, path, next)
    };
  }

  revert(
    overrides: SceneOverridesJSON,
    path: string
  ): ComponentEdit {
    const entry = entryIn(overrides.components, path);

    return new ComponentEdit(
      this.#data.revert(entry?.data ?? {}),
      this.#assets.revert(entry?.assets ?? {}),
      this.#bindings.revert(entry?.bindings ?? {})
    );
  }

  toCommand(
    id: string,
    path: string
  ): ComponentOverriddenCommand {
    const set = ComponentEdit.#entry(
      this.#data.set,
      this.#assets.set,
      this.#bindings.set
    );
    const data = this.#data.unset;
    const assets = this.#assets.unset;
    const bindings = this.#bindings.unset;
    const unset = {
      ...data.length === 0 ? {} : { data: [...data] },
      ...assets.length === 0 ? {} : { assets: [...assets] },
      ...bindings.length === 0 ? {} : { bindings: [...bindings] }
    };

    return {
      action: "component-overridden",
      id,
      path,
      ...set === undefined ? {} : { set },
      ...hasKeys(unset) ? { unset } : {}
    };
  }
}

function entryIn<TEntry>(
  entries: Readonly<Record<string, TEntry>> | undefined,
  path: string
): TEntry | undefined {
  return entries !== undefined && Object.hasOwn(entries, path) ? entries[path] : undefined;
}

function withEntry<TEntry>(
  entries: Record<string, TEntry> | undefined,
  path: string,
  entry: TEntry | undefined
): Record<string, TEntry> | undefined {
  const next = { ...entries };
  if (entry === undefined) {
    delete next[path];
  }
  else {
    next[path] = entry;
  }

  return hasKeys(next) ? next : undefined;
}

function hasKeys(
  value: object
): boolean {
  return Object.keys(value).length > 0;
}
