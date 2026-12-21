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
import { mirrorView } from "#src/collaboration/mirrorView.ts";
import { CODE_SCROLL_EVENT } from "#src/panes/code/ScriptCode.ts";
import type { CodeScroll } from "#src/panes/code/CodeViewport.ts";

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

function ada(
  room: FakeRoom,
  mirror: unknown
): void {
  if (room.peers.has("client-7")) {
    room.patchPeerPresence("client-7", { mirror });
  }
  else {
    room.addPeer("client-7", {
      profile: { username: "Ada", peerId: "ada" },
      presence: { mirror }
    });
  }
}

afterEach(() => {
  PeerFollow.page.personId = null;
});

describe("mirrorView", () => {
  test("shares the scroll position and each change of it", () => {
    const room = new FakeRoom();
    const code = new FakeCode();
    const release = mirrorView({ room, code });

    code.scrollBy({ line: 12, column: 3 });
    release();

    assert.deepEqual(
      room.presencePatches.map((patch) => patch.mirror),
      [{ line: 0, column: 0 }, { line: 12, column: 3 }]
    );
  });

  test("scrolls with the followed person and stays there once following stops", () => {
    const room = new FakeRoom();
    const code = new FakeCode();
    const release = mirrorView({ room, code });
    code.scrollBy({ line: 4, column: 0 });
    ada(room, { line: 40, column: 2 });

    PeerFollow.page.personId = "ada";
    const landed = code.codeScroll;
    ada(room, { line: 41, column: 2 });
    ada(room, { line: -3, column: 2 });
    PeerFollow.page.personId = null;
    release();

    assert.deepEqual(landed, { line: 40, column: 2 });
    assert.deepEqual(code.codeScroll, { line: 41, column: 2 });
  });

  test("tells the shell the view is mirrored until it is released", () => {
    const release = mirrorView({
      room: new FakeRoom(),
      code: new FakeCode()
    });
    const mirrored = PeerFollow.page.mirrors;
    release();

    assert.deepEqual([mirrored, PeerFollow.page.mirrors], [true, false]);
  });
});
