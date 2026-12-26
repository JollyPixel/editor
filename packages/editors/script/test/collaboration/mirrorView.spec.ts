// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Third-party Dependencies
import { PeerFollow } from "@jolly-pixel/editor.host";
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import { mirrorView } from "#src/collaboration/mirrorView.ts";
import { CODE_SCROLL_EVENT } from "#src/panes/code/ScriptCode.ts";
import type { CodeScroll } from "#src/panes/code/CodeViewport.ts";
import {
  followAda,
  shareAsAda
} from "../helpers/followAda.ts";

class FakeCode extends EventTarget {
  codeScroll: CodeScroll = {
    line: 0,
    column: 0
  };

  adoptScroll(
    scroll: CodeScroll
  ): void {
    this.scrollBy(scroll);
  }

  scrollBy(
    scroll: CodeScroll
  ): void {
    this.codeScroll = scroll;
    this.dispatchEvent(new Event(CODE_SCROLL_EVENT));
  }
}

describe("mirrorView", () => {
  test("shares the scroll position and each change of it, mirrored until released", () => {
    const room = new FakeRoom();
    const code = new FakeCode();
    const release = mirrorView({ room, code });

    assert.equal(PeerFollow.page.mirrors, true);
    code.scrollBy({ line: 12, column: 3 });
    release();
    code.scrollBy({ line: 13, column: 3 });

    assert.equal(PeerFollow.page.mirrors, false);
    assert.deepEqual(
      room.presencePatches.map((patch) => patch.mirror),
      [{ line: 0, column: 0 }, { line: 12, column: 3 }]
    );
  });

  test("scrolls with the followed person and stays there once following stops", (t) => {
    const room = new FakeRoom();
    const code = new FakeCode();
    const release = mirrorView({ room, code });
    code.scrollBy({ line: 4, column: 0 });
    shareAsAda(room, { mirror: { line: 40, column: 2 } });

    const unfollow = followAda(t);
    const landed = code.codeScroll;
    shareAsAda(room, { mirror: { line: 41, column: 2 } });
    shareAsAda(room, { mirror: { line: -3, column: 2 } });
    unfollow();
    release();

    assert.deepEqual(landed, { line: 40, column: 2 });
    assert.deepEqual(code.codeScroll, { line: 41, column: 2 });
  });
});
