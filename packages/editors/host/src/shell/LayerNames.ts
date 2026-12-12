export const LAYER_SETS = ["render", "collision"] as const;

export type LayerSet = typeof LAYER_SETS[number];

export type LayerNamesJSON = Record<LayerSet, string[]>;

export class LayerNames {
  static readonly NONE = new LayerNames({
    render: [],
    collision: []
  });

  readonly #sets: Readonly<Record<LayerSet, readonly string[]>>;

  constructor(
    json: Readonly<Record<LayerSet, readonly string[]>>
  ) {
    this.#sets = {
      render: json.render.map((name) => name.trim()),
      collision: json.collision.map((name) => name.trim())
    };
  }

  names(
    set: LayerSet
  ): Record<number, string> {
    const names: Record<number, string> = {};
    for (const [layer, name] of this.#sets[set].entries()) {
      if (name !== "") {
        names[layer] = name;
      }
    }

    return names;
  }

  toJSON(): LayerNamesJSON {
    return {
      render: [...this.#sets.render],
      collision: [...this.#sets.collision]
    };
  }
}
