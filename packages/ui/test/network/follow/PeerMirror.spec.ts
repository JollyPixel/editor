// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import { mirrorPanes } from "../../../src/network/follow/mirrorPanes.ts";
import { PeerFollow } from "../../../src/network/follow/PeerFollow.ts";
import { PeerMirror } from "../../../src/network/follow/PeerMirror.ts";

function mirroring(
  adoptable: (tool: string) => boolean = () => true
) {
  const room = new FakeRoom();
  const follow = new PeerFollow();
  const changes = new EventTarget();
  const adopted: string[] = [];
  const released: string[] = [];
  let tool = "brush";

  function subscribe(
    type: string
  ) {
    return (listener: () => void) => {
      changes.addEventListener(type, listener);

      return () => changes.removeEventListener(type, listener);
    };
  }

  function pick(
    next: string
  ): void {
    tool = next;
    changes.dispatchEvent(new Event("pick"));
  }

  const mirror = new PeerMirror<string>({
    room,
    follow,
    decode: (value) => (typeof value === "string" ? value : undefined),
    local: {
      read: () => tool,
      subscribe: subscribe("pick")
    },
    adopt: (shared) => {
      adopted.push(shared);
      if (adoptable(shared)) {
        pick(shared);
      }
    },
    release: (own) => {
      released.push(own);
      pick(own);
    },
    arrivals: subscribe("arrival")
  });

  return {
    room,
    follow,
    mirror,
    adopted,
    released,
    pick,
    arrive: () => changes.dispatchEvent(new Event("arrival")),
    tool: () => tool
  };
}

class FakeLayout extends EventTarget {
  active = ["blocks"];
  saved = ["blocks"];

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

function paneMirroring() {
  const room = new FakeRoom();
  const follow = new PeerFollow();
  const layout = new FakeLayout();

  return {
    room,
    follow,
    layout,
    release: mirrorPanes({ room, layout, follow })
  };
}

describe("PeerMirror", () => {
  test("shares the local state at once and on each change until disposed", () => {
    const { room, mirror, pick } = mirroring();

    pick("select");
    pick("select");
    mirror.dispose();
    pick("erase");

    assert.deepEqual(
      room.presencePatches.map((patch) => patch.mirror).filter((state) => state !== null),
      ["brush", "select"]
    );
  });

  test("adopts what the followed person shares from any connection, now and later, until disposed", () => {
    const { room, follow, mirror, adopted } = mirroring();
    const profile = { username: "Ada", peerId: "ada" };
    room.addPeer("scene-tab", { profile });
    room.addPeer("map-tab", { profile, presence: { mirror: "select" } });
    room.addPeer("bob", { presence: { mirror: "erase" } });

    follow.personId = "ada";
    room.patchPeerPresence("map-tab", { mirror: "fill" });
    room.patchPeerPresence("bob", { mirror: "pick" });
    assert.deepEqual(adopted, ["select", "fill"]);
    assert.deepEqual([mirror.shared("bob"), mirror.shared("nobody")], ["pick", undefined]);

    mirror.dispose();
    room.patchPeerPresence("map-tab", { mirror: "erase" });
    assert.deepEqual(adopted, ["select", "fill"]);
  });

  test("hands back its own state once following stops or the person leaves", () => {
    const { room, follow, released } = mirroring();
    room.addPeer("ada", { presence: { mirror: "select" } });

    follow.personId = "ada";
    follow.personId = null;
    assert.deepEqual(released, ["brush"]);

    follow.personId = "ada";
    room.removePeer("ada");
    assert.deepEqual(released, ["brush", "brush"]);
  });

  test("adopts the followed state again each time the local document gains content", () => {
    const layers = new Set<string>();
    const { room, follow, mirror, adopted, arrive, tool } = mirroring((layer) => layers.has(layer));
    room.addPeer("ada", { presence: { mirror: "roof" } });

    arrive();
    follow.personId = "ada";
    assert.equal(tool(), "brush");
    layers.add("roof");
    arrive();
    assert.equal(tool(), "roof");
    follow.personId = null;
    arrive();
    follow.personId = "ada";
    mirror.dispose();
    arrive();

    assert.deepEqual(adopted, ["roof", "roof", "roof"]);
  });
});

describe("mirrorPanes", () => {
  test("shares the active panes at once and on each layout change", () => {
    const { room, layout, release } = paneMirroring();

    layout.showPane("layers");
    release();
    layout.showPane("paint");

    assert.deepEqual(
      room.presencePatches.map((patch) => patch.panes).filter(Array.isArray),
      [["blocks"], ["layers"]]
    );
  });

  test("previews the followed person's panes without saving them, then shows its own again", () => {
    const { room, follow, layout } = paneMirroring();
    room.addPeer("ada", { presence: { panes: ["layers"] } });

    follow.personId = "ada";
    assert.deepEqual(layout.active, ["layers"]);
    room.patchPeerPresence("ada", { panes: ["paint"] });
    assert.deepEqual(layout.active, ["paint"]);
    assert.deepEqual(layout.saved, ["blocks"]);

    follow.personId = null;
    assert.deepEqual(layout.active, ["blocks"]);
  });

  test("ignores a value that is not a short list of pane keys", () => {
    const { room, follow, layout } = paneMirroring();
    room.addPeer("ada");
    follow.personId = "ada";

    for (const panes of [
      "layers",
      ["layers", 4],
      ["x".repeat(65)],
      Array.from({ length: 65 }, () => "layers")
    ]) {
      room.patchPeerPresence("ada", { panes });
      assert.deepEqual(layout.active, ["blocks"]);
    }
  });

  test("does nothing on a page without a layout", () => {
    const room = new FakeRoom();

    mirrorPanes({ room })();

    assert.deepEqual(room.presencePatches, []);
  });
});
