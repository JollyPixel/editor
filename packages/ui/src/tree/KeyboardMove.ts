// Import Internal Dependencies
import type { TreeDropWhere } from "./contract.ts";
import type { FlatTreeRow } from "./model.ts";

// CONSTANTS
const kWhereOrder: readonly TreeDropWhere[] = [
  "above",
  "inside",
  "below"
];

export class KeyboardMove {
  static begin<TData>(
    rows: readonly FlatTreeRow<TData>[],
    selected: readonly string[],
    activeId: string
  ): KeyboardMove | null {
    const movedIds = selected.includes(activeId) ? [...selected] : [activeId];
    const inside = KeyboardMove.#insideMoved(rows, movedIds);
    const cursor = rows.find(
      (row) => !inside.has(row.node.id)
    );

    return cursor === undefined ?
      null :
      new KeyboardMove(movedIds, cursor.node.id, "below");
  }

  static #insideMoved<TData>(
    rows: readonly FlatTreeRow<TData>[],
    movedIds: readonly string[]
  ): Set<string> {
    const inside = new Set(movedIds);
    for (const row of rows) {
      if (row.parentId !== null && inside.has(row.parentId)) {
        inside.add(row.node.id);
      }
    }

    return inside;
  }

  readonly kind = "keyboard-move";
  readonly movedIds: string[];
  readonly cursorId: string;
  readonly where: TreeDropWhere;

  private constructor(
    movedIds: string[],
    cursorId: string,
    where: TreeDropWhere
  ) {
    this.movedIds = movedIds;
    this.cursorId = cursorId;
    this.where = where;
  }

  step<TData>(
    rows: readonly FlatTreeRow<TData>[],
    delta: -1 | 1
  ): KeyboardMove {
    const inside = KeyboardMove.#insideMoved(rows, this.movedIds);
    let index = delta + rows.findIndex(
      (row) => row.node.id === this.cursorId
    );
    while (index >= 0 && index < rows.length) {
      const { id } = rows[index].node;
      if (!inside.has(id)) {
        return new KeyboardMove(this.movedIds, id, this.where);
      }
      index += delta;
    }

    return this;
  }

  cycle(
    delta: -1 | 1
  ): KeyboardMove {
    const { length } = kWhereOrder;
    const position = kWhereOrder.indexOf(this.where) + delta + length;

    return new KeyboardMove(
      this.movedIds,
      this.cursorId,
      kWhereOrder[position % length]
    );
  }
}
