// Import Third-party Dependencies
import { clamp } from "@jolly-pixel/math";

// Import Internal Dependencies
import {
  nodeKey,
  type NodeKey
} from "../lod/nodeKey.ts";
import type { SelectedNode } from "../lod/QuadtreeSelection.ts";
import type { DrawnNode } from "./NodeBatch.ts";

// CONSTANTS
const kSwapMilliseconds = 450;

interface NodeSwap {
  node: SelectedNode;
  incoming: boolean;
  start: number | null;
  progress: number;
}

export class NodeSwaps {
  #swaps = new Map<NodeKey, NodeSwap>();

  get active(): boolean {
    for (const swap of this.#swaps.values()) {
      if (!swap.incoming || swap.start !== null) {
        return true;
      }
    }

    return false;
  }

  select(
    selected: readonly SelectedNode[],
    now: number
  ): void {
    const previous = this.#swaps;
    const next = new Map<NodeKey, NodeSwap>();
    const arrived: NodeSwap[] = [];
    for (const node of selected) {
      const key = nodeKey(node.x, node.z, node.size, node.level);
      const known = previous.get(key);
      if (known === undefined) {
        const swap = { node, incoming: true, start: null, progress: 1 };
        next.set(key, swap);
        arrived.push(swap);
        continue;
      }

      previous.delete(key);
      if (!known.incoming) {
        known.start = now - (1 - known.progress) * kSwapMilliseconds;
        known.incoming = true;
      }
      known.node = node;
      next.set(key, known);
    }

    const left = [...previous.values()];
    for (const swap of arrived) {
      if (left.some((old) => overlaps(old.node, swap.node))) {
        swap.start = now;
      }
    }
    const fading = [...next.values()].filter((swap) => swap.start !== null);
    for (const [key, swap] of previous) {
      if (fading.some((fresh) => overlaps(fresh.node, swap.node))) {
        swap.incoming = false;
        next.set(key, swap);
      }
    }
    this.#swaps = next;
  }

  advance(
    now: number
  ): DrawnNode[] {
    const incoming: NodeSwap[] = [];
    for (const swap of this.#swaps.values()) {
      if (swap.incoming && swap.start !== null) {
        swap.progress = clamp((now - swap.start) / kSwapMilliseconds, 0, 1);
        if (swap.progress >= 1) {
          swap.start = null;
        }
      }
      if (swap.incoming) {
        incoming.push(swap);
      }
    }

    const drawn: DrawnNode[] = [];
    for (const [key, swap] of this.#swaps) {
      if (!swap.incoming) {
        swap.progress = coveredProgress(swap, incoming);
        if (swap.progress >= 1) {
          this.#swaps.delete(key);
          continue;
        }
      }

      drawn.push({ node: swap.node, progress: swap.progress, incoming: swap.incoming });
    }

    return drawn;
  }

  clear(): void {
    this.#swaps.clear();
  }
}

function coveredProgress(
  outgoing: NodeSwap,
  incoming: readonly NodeSwap[]
): number {
  let progress = 1;
  for (const swap of incoming) {
    if (swap.progress < progress && overlaps(swap.node, outgoing.node)) {
      progress = swap.progress;
    }
  }

  return progress;
}

function overlaps(
  left: SelectedNode,
  right: SelectedNode
): boolean {
  return left.x < right.x + right.size && right.x < left.x + left.size &&
    left.z < right.z + right.size && right.z < left.z + left.size;
}
