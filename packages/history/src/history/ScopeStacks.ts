// Import Internal Dependencies
import type { HistoryStep } from "./HistoryStep.ts";
import type {
  HistoryScopeState,
  HistoryStepInfo
} from "./HistoryState.ts";

export type StackSide = "undo" | "redo";

// CONSTANTS
const kOpposite: Record<StackSide, StackSide> = {
  undo: "redo",
  redo: "undo"
};

export class ScopeStacks<
  TScope extends string
> {
  #limit: number;
  #stacks: Record<StackSide, HistoryStep<TScope>[]> = {
    undo: [],
    redo: []
  };

  constructor(
    limit: number
  ) {
    this.#limit = limit;
  }

  get state(): HistoryScopeState {
    const undoable = this.#stacks.undo.filter(
      ({ refused }) => !refused
    );
    const redoable = this.#stacks.redo.filter(
      ({ refused }) => !refused
    );

    return {
      canUndo: undoable.length > 0,
      canRedo: redoable.length > 0,
      undoLabel: undoable.at(-1)?.label ?? null,
      redoLabel: redoable.at(-1)?.label ?? null,
      undoCount: undoable.length,
      redoCount: redoable.length,
      refused: [...this]
        .map(({ info }) => info)
        .filter((info): info is HistoryStepInfo => info !== null)
        .reverse()
    };
  }

  record(
    step: HistoryStep<TScope>
  ): void {
    this.#stacks.redo = [];
    this.#push("undo", step);
  }

  * newestFirst(
    side: StackSide
  ): IterableIterator<HistoryStep<TScope>> {
    for (const step of this.#stacks[side].toReversed()) {
      if (this.#stacks[side].includes(step)) {
        yield step;
      }
    }
  }

  cross(
    step: HistoryStep<TScope>,
    side: StackSide,
    replay: (file: (replayed: HistoryStep<TScope>) => void) => boolean
  ): boolean {
    const index = this.#stacks[side].indexOf(step);
    this.#stacks[side].splice(index, 1);

    const crossed = replay(
      (replayed) => this.#push(kOpposite[side], replayed)
    );
    if (!crossed) {
      this.#stacks[side].splice(index, 0, step);
    }

    return crossed;
  }

  restore(
    replayed: HistoryStep<TScope>,
    source: HistoryStep<TScope>
  ): boolean {
    for (const side of ["undo", "redo"] as const) {
      const index = this.#stacks[side].indexOf(replayed);
      if (index !== -1) {
        this.#stacks[side].splice(index, 1);
        this.#push(kOpposite[side], source);

        return true;
      }
    }

    return false;
  }

  discard(): void {
    for (const step of this) {
      step.discard();
    }
    this.#stacks = {
      undo: [],
      redo: []
    };
  }

  * [Symbol.iterator](): IterableIterator<HistoryStep<TScope>> {
    yield* this.#stacks.undo;
    yield* this.#stacks.redo;
  }

  #push(
    side: StackSide,
    step: HistoryStep<TScope>
  ): void {
    const stack = this.#stacks[side];
    stack.push(step);
    if (stack.length > this.#limit) {
      stack.shift();
    }
  }
}
