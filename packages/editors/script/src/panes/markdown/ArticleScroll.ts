// CONSTANTS
const kOffsetPrecision = 1_000;

export interface BlockBox {
  readonly top: number;
  readonly height: number;
}

export interface ArticleScrollSnapshot {
  readonly block: number;
  readonly offset: number;
}

export class ArticleScroll {
  static readonly top = new ArticleScroll(0, 0);

  static reading(
    boxes: Iterable<BlockBox>
  ): ArticleScroll {
    let block = 0;
    let last: ArticleScroll | null = null;
    for (const box of boxes) {
      if (box.height > 0) {
        last = new ArticleScroll(block, Math.min(1, -box.top / box.height));
        if (box.top + box.height > 0) {
          return last;
        }
      }
      block++;
    }

    return last ?? ArticleScroll.top;
  }

  readonly block: number;
  readonly offset: number;

  constructor(
    block: number,
    offset: number
  ) {
    this.block = block;
    this.offset = Math.round(offset * kOffsetPrecision) / kOffsetPrecision;
  }

  distance(
    boxes: readonly BlockBox[]
  ): number {
    const box = boxes.at(Math.min(this.block, boxes.length - 1));

    return box === undefined ? 0 : box.top + (this.offset * box.height);
  }

  toJSON(): ArticleScrollSnapshot {
    return {
      block: this.block,
      offset: this.offset
    };
  }
}
