// Import Internal Dependencies
import {
  definedValues,
  FieldEdit,
  keysIn
} from "./FieldEdit.ts";
import type {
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

type ActorOverrideView = NonNullable<SceneOverridesView["actors"]>[string];
type ComponentGroup = keyof SceneComponentOverrideJSON;
type GroupFields = Record<string, unknown>;

// CONSTANTS
const kComponentGroups: readonly ComponentGroup[] = [
  "data",
  "assets",
  "bindings",
  "connections"
];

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
    return ComponentEdit.#each(
      (group) => new FieldEdit<GroupFields>(command.set?.[group], command.unset?.[group])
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

    return ComponentEdit.#each(
      (group) => new FieldEdit<GroupFields>({}, keysIn(entry?.[group] ?? {}))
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
    const group = kComponentGroups.find((name) => name === field.slice(0, dot));
    const values: Readonly<GroupFields> = group === undefined ? {} : entry?.[group] ?? {};

    return Object.hasOwn(values, key) ? values[key] : undefined;
  }

  static #each(
    edit: (group: ComponentGroup) => FieldEdit<GroupFields>
  ): ComponentEdit {
    return new ComponentEdit(new Map(kComponentGroups.map((group) => [group, edit(group)])));
  }

  readonly group = "components";
  readonly #edits: ReadonlyMap<ComponentGroup, FieldEdit<GroupFields>>;

  constructor(
    edits: ReadonlyMap<ComponentGroup, FieldEdit<GroupFields>>
  ) {
    this.#edits = edits;
  }

  get contradicts(): boolean {
    return [...this.#edits.values()].some((edit) => edit.contradicts);
  }

  fields(): string[] {
    return [...this.#edits].flatMap(
      ([group, edit]) => edit.fields().map((key) => `${group}.${key}`)
    );
  }

  applyTo(
    overrides: SceneOverridesJSON,
    path: string
  ): SceneOverridesJSON {
    const entry = entryIn(overrides.components, path);

    return {
      ...overrides,
      components: withEntry(
        overrides.components,
        path,
        this.#toEntry((edit, group) => edit.applyTo(entry?.[group] ?? {}))
      )
    };
  }

  revert(
    overrides: SceneOverridesJSON,
    path: string
  ): ComponentEdit {
    const entry = entryIn(overrides.components, path);

    return new ComponentEdit(new Map(Array.from(
      this.#edits,
      ([group, edit]) => [group, edit.revert(entry?.[group] ?? {})]
    )));
  }

  toCommand(
    id: string,
    path: string
  ): ComponentOverriddenCommand {
    const set = this.#toEntry((edit) => edit.set);
    const unset = Object.fromEntries(
      [...this.#edits].flatMap(
        ([group, edit]) => (edit.unset.length === 0 ? [] : [[group, [...edit.unset]]])
      )
    );

    return {
      action: "component-overridden",
      id,
      path,
      ...set === undefined ? {} : { set },
      ...hasKeys(unset) ? { unset } : {}
    };
  }

  #toEntry(
    read: (edit: FieldEdit<GroupFields>, group: ComponentGroup) => GroupFields
  ): SceneComponentOverrideJSON | undefined {
    const entry = Object.fromEntries(
      Array.from(this.#edits, ([group, edit]) => [group, definedValues(read(edit, group))] as const)
        .filter(([, fields]) => hasKeys(fields))
    ) as SceneComponentOverrideJSON;

    return hasKeys(entry) ? entry : undefined;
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
