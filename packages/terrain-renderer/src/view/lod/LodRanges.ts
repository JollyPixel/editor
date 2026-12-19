// CONSTANTS
export const LEAF_NODE_SIZE = 32;
export const LOD_LEVELS = 6;
export const REGION_SIZE = LEAF_NODE_SIZE * 2 ** (LOD_LEVELS - 1);
export const NODE_RESOLUTION = LEAF_NODE_SIZE;
export const LEAF_SPACING = LEAF_NODE_SIZE / NODE_RESOLUTION;

export interface LodRangesOptions {
  /**
   * Distance in metres within which leaves are drawn. At least twice the
   * leaf size.
   * @default 80
   */
  leafRange?: number;
  /**
   * Factor from one level's distance to the next coarser one's; above 2,
   * coarse levels keep their detail farther. Between 2 and 4.
   * @default 2
   */
  rangeRatio?: number;
}

export class LodRanges {
  readonly leafRange: number;
  readonly rangeRatio: number;

  constructor(
    options: LodRangesOptions = {}
  ) {
    const {
      leafRange = 80,
      rangeRatio = 2
    } = options;
    if (!(leafRange >= LEAF_NODE_SIZE * 2)) {
      throw new RangeError(`leafRange must be at least ${LEAF_NODE_SIZE * 2} m, got ${leafRange}.`);
    }
    if (!(rangeRatio >= 2 && rangeRatio <= 4)) {
      throw new RangeError(`rangeRatio must lie in [2, 4], got ${rangeRatio}.`);
    }

    this.leafRange = leafRange;
    this.rangeRatio = rangeRatio;
  }

  get rootLevel(): number {
    return LOD_LEVELS - 1;
  }

  nodeSize(
    level: number
  ): number {
    return LEAF_NODE_SIZE * 2 ** level;
  }

  range(
    level: number
  ): number {
    return this.leafRange * this.rangeRatio ** level;
  }
}
