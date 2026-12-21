// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  afterEach,
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import { PeerFollow } from "@jolly-pixel/editor.host";
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import {
  mirrorArticle,
  type ArticleMode,
  type ArticlePane
} from "#src/collaboration/mirrorArticle.ts";
import { ArticleScroll } from "#src/panes/markdown/ArticleScroll.ts";

class FakePane implements ArticlePane {
  mode: ArticleMode = "visual";
  previews: Array<ArticleMode | null> = [];
  #listeners = new Set<() => void>();

  preview(
    mode: ArticleMode | null
  ): void {
    this.previews.push(mode);
  }

  subscribe(
    _event: "change",
    listener: () => void
  ): () => void {
    this.#listeners.add(listener);

    return () => this.#listeners.delete(listener);
  }

  switchTo(
    mode: ArticleMode
  ): void {
    this.mode = mode;
    for (const listener of this.#listeners) {
      listener();
    }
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

function ada(
  room: FakeRoom,
  article: unknown
): void {
  if (room.peers.has("client-7")) {
    room.patchPeerPresence("client-7", { article });
  }
  else {
    room.addPeer("client-7", {
      profile: { username: "Ada", peerId: "ada" },
      presence: { article }
    });
  }
}

afterEach(() => {
  PeerFollow.page.personId = null;
});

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

  test("previews the followed person's mode and reading, then lets go of it", () => {
    const room = new FakeRoom();
    const pane = new FakePane();
    const view = new FakeView();
    const release = mirrorArticle({ room, pane, view });
    ada(room, { mode: "source", block: 3, offset: 0 });

    PeerFollow.page.personId = "ada";
    ada(room, { mode: "visual", block: 4, offset: -0.1 });
    ada(room, { mode: "visual", block: -1, offset: 0 });
    ada(room, { mode: "visual", block: 4, offset: 2 });
    ada(room, { mode: "split", block: 4, offset: 0 });
    PeerFollow.page.personId = null;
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
