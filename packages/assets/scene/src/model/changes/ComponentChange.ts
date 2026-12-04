// Import Internal Dependencies
import {
  definedValues,
  FieldEdit
} from "./FieldEdit.ts";
import { OverrideChange } from "./OverrideChange.ts";
import type {
  JSONObject,
  SceneCommand,
  SceneComponentView
} from "../types.ts";

type ComponentChangedCommand = Extract<SceneCommand, { action: "component-changed"; }>;

export interface ComponentChangeInit {
  data?: JSONObject;
  /**
   * Top-level fields removed from the data.
   */
  unset?: Iterable<string>;
}

export class ComponentChange {
  static readonly NONE = new ComponentChange({});

  static parse(
    init: ComponentChangeInit
  ): ComponentChange | null {
    const change = new ComponentChange(init);

    return change.#edit.touchesNothing || change.#edit.contradicts ? null : change;
  }

  readonly #data: JSONObject;
  readonly #edit: FieldEdit<JSONObject>;

  constructor(
    init: ComponentChangeInit
  ) {
    this.#data = init.data ?? {};
    this.#edit = new FieldEdit<JSONObject>(this.#data, init.unset);
  }

  get data(): JSONObject {
    return this.#data;
  }

  fields(): string[] {
    return this.#edit.fields();
  }

  applyTo(
    data: SceneComponentView["data"]
  ): SceneComponentView["data"] {
    const unset = new Set(this.#edit.unset);

    return Object.fromEntries(
      Object.entries({
        ...data,
        ...structuredClone(this.#data)
      }).filter(([key]) => !unset.has(key))
    );
  }

  revert(
    data: SceneComponentView["data"]
  ): ComponentChange {
    const { set, unset } = this.#edit.revert(data);

    return new ComponentChange({
      data: definedValues(set),
      unset
    });
  }

  toCommand(
    id: string
  ): ComponentChangedCommand {
    const { unset } = this.#edit;

    return {
      action: "component-changed",
      id,
      data: this.#data,
      ...unset.length === 0 ? {} : { unset: [...unset] }
    };
  }

  toOverride(
    instanceId: string,
    path: string
  ): OverrideChange {
    const { unset } = this.#edit;

    return OverrideChange.component({
      id: instanceId,
      path,
      ...Object.keys(this.#data).length === 0 ?
        {} :
        { set: { data: this.#data } },
      ...unset.length === 0 ? {} : { unset: { data: [...unset] } }
    });
  }
}
