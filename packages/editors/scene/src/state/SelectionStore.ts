// Import Third-party Dependencies
import type { SceneDocument } from "@jolly-pixel/asset.scene/client";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import type { SceneLiveView } from "../editing/SceneEditing.ts";

export type ExpandedActors = Pick<
  SceneLiveView,
  "expandedActor" | "componentEntry" | "subscribe"
>;

export type SelectionStoreEvents = {
  change: (ids: readonly string[]) => void;
};

export interface ComponentFocus {
  readonly ownerId: string;
  readonly componentId: string;
}

export class SelectionStore extends Emitter<SelectionStoreEvents> {
  #ids: readonly string[] = [];
  #focused: ComponentFocus | null = null;
  #document: SceneDocument;
  #expanded: ExpandedActors;
  #unsubscribe: (() => void)[];

  constructor(
    document: SceneDocument,
    expanded: ExpandedActors
  ) {
    super();
    this.#document = document;
    this.#expanded = expanded;
    const prune = (): void => this.show(this.#ids, this.#focused);
    this.#unsubscribe = [
      document.subscribe("change", prune),
      document.subscribe("reset", prune),
      expanded.subscribe("actorsChange", prune)
    ];
  }

  get ids(): readonly string[] {
    return this.#ids;
  }

  get primary(): string | null {
    return this.#ids[0] ?? null;
  }

  get focused(): ComponentFocus | null {
    return this.#focused;
  }

  has(
    id: string
  ): boolean {
    return this.#ids.includes(id);
  }

  select(
    ids: Iterable<string>
  ): void {
    this.#update([...new Set(ids)], null);
  }

  focus(
    focus: ComponentFocus
  ): void {
    this.#update([focus.ownerId], {
      ownerId: focus.ownerId,
      componentId: focus.componentId
    });
  }

  blur(): void {
    this.#update(this.#ids, null);
  }

  show(
    ids: Iterable<string>,
    focused: ComponentFocus | null
  ): void {
    const { tree } = this.#document;
    const known = [...new Set(ids)].filter(
      (id) => tree.has(id) || this.#expanded.expandedActor(id) !== null
    );
    const kept = focused !== null && known.includes(focused.ownerId) && (
      tree.component(focused.componentId) !== undefined ||
      this.#expanded.componentEntry(focused.componentId) !== null
    );
    this.#update(known, kept ? focused : null);
  }

  toggle(
    id: string
  ): void {
    this.select(this.has(id) ?
      this.#ids.filter((selected) => selected !== id) :
      [id, ...this.#ids]);
  }

  dispose(): void {
    for (const unsubscribe of this.#unsubscribe) {
      unsubscribe();
    }
  }

  #update(
    ids: readonly string[],
    focused: ComponentFocus | null
  ): void {
    if (
      focused?.componentId === this.#focused?.componentId &&
      ids.length === this.#ids.length &&
      ids.every((id, index) => id === this.#ids[index])
    ) {
      return;
    }

    this.#ids = ids;
    this.#focused = focused;
    this.emit("change", ids);
  }
}
