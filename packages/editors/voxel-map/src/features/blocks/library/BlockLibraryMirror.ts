// Import Third-party Dependencies
import type { Room } from "@jolly-pixel/network/client";
import { PeerMirror } from "@jolly-pixel/ui/network";

// Import Internal Dependencies
import type { BlockGrid } from "./BlockGrid.ts";

// CONSTANTS
const kShareDelayMs = 50;

interface BlockAnchor {
  id: number;
  offset: number;
}

interface LibraryBlock {
  readonly id: number;
}

export interface BlockLibraryChannel {
  room: Room;
  key: string;
}

function decodeAnchor(
  value: unknown
): BlockAnchor | null | undefined {
  if (value === null) {
    return null;
  }
  if (typeof value !== "object") {
    return undefined;
  }

  const id: unknown = Reflect.get(value, "id");
  const offset: unknown = Reflect.get(value, "offset");

  return typeof id === "number" && Number.isSafeInteger(id) &&
    typeof offset === "number" && offset >= 0 && offset < 1 ?
    { id, offset } :
    undefined;
}

export class BlockLibraryMirror {
  readonly #mirror: PeerMirror<BlockAnchor | null>;
  readonly #scroller: HTMLElement;
  #grid: BlockGrid | null = null;
  #blocks: readonly LibraryBlock[] = [];
  #anchor: BlockAnchor | null = null;
  #notify: (() => void) | null = null;
  #timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    channel: BlockLibraryChannel,
    scroller: HTMLElement
  ) {
    this.#scroller = scroller;
    this.#mirror = new PeerMirror<BlockAnchor | null>({
      ...channel,
      decode: decodeAnchor,
      local: {
        read: () => this.#read(),
        subscribe: (listener) => {
          this.#notify = listener;
          scroller.addEventListener("scroll", this.#onScroll, { passive: true });

          return () => scroller.removeEventListener("scroll", this.#onScroll);
        }
      },
      adopt: (anchor) => {
        this.#anchor = anchor;
        this.#show(anchor);
      },
      release: (own) => {
        this.#anchor = null;
        if (own === null) {
          this.#scroller.scrollTop = 0;
        }
        else {
          this.#show(own);
        }
        this.#notify?.();
      }
    });
  }

  get following(): boolean {
    return this.#anchor !== null;
  }

  layout(
    grid: BlockGrid,
    blocks: readonly LibraryBlock[]
  ): void {
    this.#grid = grid;
    this.#blocks = blocks;
    if (this.#anchor === null) {
      this.#notify?.();
    }
    else {
      this.#show(this.#anchor);
    }
  }

  dispose(): void {
    if (this.#timer !== null) {
      clearTimeout(this.#timer);
    }
    this.#mirror.dispose();
  }

  #read(): BlockAnchor | null {
    const grid = this.#grid;
    if (grid === null) {
      return null;
    }

    const position = Math.max(0, this.#scroller.scrollTop) / grid.cellSize;
    const row = Math.floor(position);
    const block = this.#blocks[row * grid.cols];

    return block === undefined ? null : {
      id: block.id,
      offset: position - row
    };
  }

  #show(
    anchor: BlockAnchor | null
  ): void {
    const grid = this.#grid;
    if (anchor === null || grid === null) {
      return;
    }

    const index = this.#blocks.findIndex((block) => block.id === anchor.id);
    if (index >= 0) {
      this.#scroller.scrollTop = grid.cellAt(index).y + (anchor.offset * grid.cellSize);
    }
  }

  readonly #onScroll = (): void => {
    if (!this.following) {
      this.#timer ??= setTimeout(() => {
        this.#timer = null;
        if (!this.following) {
          this.#notify?.();
        }
      }, kShareDelayMs);
    }
  };
}
