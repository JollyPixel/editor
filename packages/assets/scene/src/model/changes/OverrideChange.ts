// Import Internal Dependencies
import {
  ActorEdit,
  ComponentEdit,
  type ActorOverriddenCommand,
  type ComponentOverriddenCommand,
  type OverrideCommand,
  type OverrideEdit,
  type OverrideGroup,
  type OverrideGroupEdits
} from "./OverrideEdits.ts";
import { ownedCopy } from "../ownedCopy.ts";
import type {
  SceneActorOverrideJSON,
  SceneComponentOverrideJSON,
  SceneOverridesJSON,
  SceneOverridesView
} from "../types.ts";

export type {
  ActorOverriddenCommand,
  ActorOverrideFields,
  ComponentOverriddenCommand,
  OverrideCommand,
  OverrideEdit,
  OverrideGroup
} from "./OverrideEdits.ts";

export interface OverrideField {
  group: OverrideGroup;
  path: string;
  field: string;
}

export type OverrideEntry =
  | { group: "actors"; path: string; entry: SceneActorOverrideJSON; }
  | { group: "components"; path: string; entry: SceneComponentOverrideJSON; };

export interface OverriddenInstance {
  id: string;
  overrides?: SceneOverridesView;
}

interface ClearingEdit {
  group: OverrideGroup;
  path: string;
  edit: OverrideEdit;
}

// CONSTANTS
const kGroups: Readonly<Record<OverrideGroup, OverrideGroupEdits>> = {
  actors: ActorEdit,
  components: ComponentEdit
};
const kGroupOrder: readonly OverrideGroup[] = ["actors", "components"];

export class OverrideChange {
  static actor(
    command: Omit<ActorOverriddenCommand, "action">
  ): OverrideChange {
    return OverrideChange.from({
      action: "actor-overridden",
      ...command
    });
  }

  static component(
    command: Omit<ComponentOverriddenCommand, "action">
  ): OverrideChange {
    return OverrideChange.from({
      action: "component-overridden",
      ...command
    });
  }

  static clearAll(
    instance: OverriddenInstance
  ): OverrideChange[] {
    return clearingEdits(instance.overrides)
      .filter(({ edit }) => edit.fields().length > 0)
      .map(({ path, edit }) => new OverrideChange(instance.id, path, edit));
  }

  static clear(
    instance: OverriddenInstance,
    group: OverrideGroup,
    path: string
  ): OverrideChange | null {
    const edit = kGroups[group].clearing(instance.overrides, path);

    return edit.fields().length === 0
      ? null
      : new OverrideChange(instance.id, path, edit);
  }

  static from(
    command: OverrideCommand
  ): OverrideChange {
    const edit = command.action === "actor-overridden" ?
      ActorEdit.from(command) :
      ComponentEdit.from(command);

    return new OverrideChange(
      command.id,
      command.path,
      edit
    );
  }

  readonly id: string;
  readonly path: string;
  readonly #edit: OverrideEdit;

  constructor(
    id: string,
    path: string,
    edit: OverrideEdit
  ) {
    this.id = id;
    this.path = path;
    this.#edit = edit;
  }

  get group(): OverrideGroup {
    return this.#edit.group;
  }

  get touchesNothing(): boolean {
    return this.fields().length === 0;
  }

  get contradicts(): boolean {
    return this.#edit.contradicts;
  }

  fields(): string[] {
    return this.#edit.fields();
  }

  applyTo(
    overrides: SceneOverridesView | undefined
  ): SceneOverridesJSON | undefined {
    return compact(
      this.#edit.applyTo(
        ownedOverrides(overrides),
        this.path
      )
    );
  }

  revert(
    overrides: SceneOverridesView | undefined
  ): OverrideChange {
    return new OverrideChange(
      this.id,
      this.path,
      this.#edit.revert(
        ownedOverrides(overrides),
        this.path
      )
    );
  }

  toCommand(): OverrideCommand {
    return this.#edit.toCommand(
      this.id,
      this.path
    );
  }
}

export function overrideFieldValue(
  overrides: SceneOverridesView | undefined,
  group: OverrideGroup,
  path: string,
  field: string
): unknown {
  return kGroups[group].value(overrides, path, field);
}

export function overrideFields(
  overrides: SceneOverridesView | undefined
): OverrideField[] {
  return clearingEdits(overrides).flatMap(({ group, path, edit }) => edit.fields().map((field) => {
    return {
      group,
      path,
      field
    };
  }));
}

export function overrideEntries(
  overrides: SceneOverridesView | undefined
): OverrideEntry[] {
  const { actors = {}, components = {} } = ownedOverrides(overrides);

  return [
    ...Object.entries(actors).map(([path, entry]): OverrideEntry => {
      return {
        group: "actors",
        path,
        entry
      };
    }),
    ...Object.entries(components).map(([path, entry]): OverrideEntry => {
      return {
        group: "components",
        path,
        entry
      };
    })
  ];
}

function clearingEdits(
  overrides: SceneOverridesView | undefined
): ClearingEdit[] {
  return kGroupOrder.flatMap((group) => kGroups[group].paths(overrides).map((path) => {
    return {
      group,
      path,
      edit: kGroups[group].clearing(overrides, path)
    };
  }));
}

function ownedOverrides(
  overrides: SceneOverridesView | undefined
): SceneOverridesJSON {
  return ownedCopy<SceneOverridesJSON>(overrides ?? {});
}

function compact(
  overrides: SceneOverridesJSON
): SceneOverridesJSON | undefined {
  const { actors, components } = overrides;
  if (actors === undefined && components === undefined) {
    return undefined;
  }

  return {
    ...actors === undefined ? {} : { actors },
    ...components === undefined ? {} : { components }
  };
}
