// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import { mirrorPanes } from "#src/shell/mirrorPanes.ts";
import { PeerFollow } from "#src/shell/PeerFollow.ts";

class FakeLayout extends EventTarget {
  active: string[];
  saved: string[];

  constructor(
    active: string[]
  ) {
    super();
    this.active = active;
    this.saved = [...active];
  }

  activePanes(): string[] {
    return [...this.active];
  }

  previewPanes(
    panes: Iterable<string>
  ): void {
    this.active = [...panes];
  }

  showPane(
    pane: string
  ): void {
    this.active = [pane];
    this.saved = [pane];
    this.dispatchEvent(new Event("jolly-layout-change"));
  }
}

describe("mirrorPanes", () => {
  test("shares the active panes at once and on each layout change", () => {
    const room = new FakeRoom();
    const layout = new FakeLayout(["blocks"]);
    const release = mirrorPanes({ room, layout, follow: new PeerFollow() });

    layout.showPane("layers");
    release();
    layout.showPane("paint");

    assert.deepEqual(
      room.presencePatches.map((patch) => patch.panes).filter((panes) => panes !== undefined),
      [["blocks"], ["layers"]]
    );
  });

  test("previews the followed person's panes, then shows its own again", () => {
    const room = new FakeRoom();
    const follow = new PeerFollow();
    const layout = new FakeLayout(["blocks"]);
    mirrorPanes({ room, layout, follow });
    room.addPeer("client-7", {
      profile: { username: "Ada", peerId: "ada" },
      presence: { panes: ["layers"] }
    });

    follow.personId = "ada";
    const first = layout.activePanes();
    room.patchPeerPresence("client-7", { panes: ["paint"] });
    const second = layout.activePanes();
    const saved = [...layout.saved];
    follow.personId = null;

    assert.deepEqual(first, ["layers"]);
    assert.deepEqual(second, ["paint"]);
    assert.deepEqual(saved, ["blocks"]);
    assert.deepEqual(layout.activePanes(), ["blocks"]);
  });

  test("ignores a value that is not a list of pane keys", () => {
    const room = new FakeRoom();
    const follow = new PeerFollow();
    const layout = new FakeLayout(["blocks"]);
    mirrorPanes({ room, layout, follow });
    room.addPeer("client-7", {
      profile: { username: "Ada", peerId: "ada" },
      presence: { panes: ["layers", 4] }
    });

    follow.personId = "ada";

    assert.deepEqual(layout.activePanes(), ["blocks"]);
  });

  test("does nothing on a page without a layout", () => {
    const room = new FakeRoom();
    const release = mirrorPanes({ room, layout: null });

    release();

    assert.deepEqual(room.presencePatches, []);
  });
});
