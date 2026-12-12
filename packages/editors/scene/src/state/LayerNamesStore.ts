// Import Third-party Dependencies
import { LayerNames } from "@jolly-pixel/editor.host";
import { Emitter } from "@openally/emitt";

export type LayerNamesStoreEvents = {
  change: (names: LayerNames) => void;
};

export class LayerNamesStore extends Emitter<LayerNamesStoreEvents> {
  #names = LayerNames.NONE;

  get names(): LayerNames {
    return this.#names;
  }

  set names(
    names: LayerNames
  ) {
    this.#names = names;
    this.emit("change", names);
  }
}
