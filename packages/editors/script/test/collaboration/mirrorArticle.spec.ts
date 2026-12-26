// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Third-party Dependencies
import { FakeRoom } from "@jolly-pixel/network/testing";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import {
  mirrorArticle,
  type ArticleMode,
  type ArticlePane
} from "#src/collaboration/mirrorArticle.ts";
import { ArticleScroll } from "#src/panes/markdown/ArticleScroll.ts";
import {
  followAda,
  shareAsAda
} from "../helpers/followAda.ts";

class FakePane extends Emitter<{ change: () => void; }> implements ArticlePane {
  mode: ArticleMode = "visual";
  previews: Array<ArticleMode | null> = [];

  preview(
    mode: ArticleMode | null
  ): void {
    this.previews.push(mode);
  }

  switchTo(
    mode: ArticleMode
  ): void {
    this.mode = mode;
    this.emit("change");
  }
}

class FakeView extends EventTarget {
  adopted: ArticleScroll[] = [];
  #scroll = ArticleScroll.top;

  get articleScroll(): ArticleScroll {
    return this.#scroll;
  }

  set articleScroll(
    value: ArticleScroll
  ) {
    this.adopted.push(value);
  }

  scrollTo(
    scroll: ArticleScroll
  ): void {
    this.#scroll = scroll;
    this.dispatchEvent(new Event("scroll"));
  }
}

describe("mirrorArticle", () => {
  test("shares the mode and where the article is read, at most once per burst", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const room = new FakeRoom();
    const pane = new FakePane();
    const view = new FakeView();
    const release = mirrorArticle({ room, pane, view });

    view.scrollTo(new ArticleScroll(1, 0.2));
    view.scrollTo(new ArticleScroll(2, 0.5));
    t.mock.timers.tick(50);
    pane.switchTo("source");
    t.mock.timers.tick(50);
    release();
    view.scrollTo(new ArticleScroll(3, 0));
    t.mock.timers.tick(50);

    assert.deepEqual(
      room.presencePatches.map((patch) => patch.article),
      [
        { mode: "visual", block: 0, offset: 0 },
        { mode: "visual", block: 2, offset: 0.5 },
        { mode: "source", block: 2, offset: 0.5 }
      ]
    );
  });

  test("previews the followed person's mode and reading, then lets go of it", (t) => {
    const room = new FakeRoom();
    const pane = new FakePane();
    const view = new FakeView();
    const release = mirrorArticle({ room, pane, view });
    shareAsAda(room, { article: { mode: "source", block: 3, offset: 0 } });

    const unfollow = followAda(t);
    shareAsAda(room, { article: { mode: "visual", block: 4, offset: -0.1 } });
    shareAsAda(room, { article: { mode: "visual", block: -1, offset: 0 } });
    shareAsAda(room, { article: { mode: "visual", block: 4, offset: 2 } });
    shareAsAda(room, { article: { mode: "split", block: 4, offset: 0 } });
    unfollow();
    release();

    assert.deepEqual(pane.previews, ["source", "visual", null]);
    assert.deepEqual(
      view.adopted.map((scroll) => scroll.toJSON()),
      [
        { block: 3, offset: 0 },
        { block: 4, offset: -0.1 }
      ]
    );
  });
});
