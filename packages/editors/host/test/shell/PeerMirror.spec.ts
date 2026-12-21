// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import { PeerFollow } from "#src/shell/PeerFollow.ts";
import { PeerMirror } from "#src/shell/PeerMirror.ts";

interface ToolState {
  tool: string;
}

interface MirrorHarness {
  room: FakeRoom;
  follow: PeerFollow;
  mirror: PeerMirror<ToolState>;
  adopted: string[];
  released: string[];
  pick(tool: string): void;
}

function decodeTool(
  value: unknown
): ToolState | undefined {
  const tool = typeof value === "object" && value !== null ?
    Reflect.get(value, "tool") :
    undefined;

  return typeof tool === "string" ? { tool } : undefined;
}

function createMirror(): MirrorHarness {
  const room = new FakeRoom();
  const follow = new PeerFollow();
  const listeners = new Set<() => void>();
  const adopted: string[] = [];
  const released: string[] = [];
  let tool = "brush";

  function pick(
    next: string
  ): void {
    tool = next;
    for (const listener of listeners) {
      listener();
    }
  }

  const mirror = new PeerMirror<ToolState>({
    room,
    follow,
    decode: decodeTool,
    local: {
      read: () => {
        return { tool };
      },
      subscribe: (listener) => {
        listeners.add(listener);

        return () => listeners.delete(listener);
      }
    },
    adopt: (state) => {
      adopted.push(state.tool);
      pick(state.tool);
    },
    release: (own) => {
      released.push(own.tool);
      pick(own.tool);
    }
  });

  return { room, follow, mirror, adopted, released, pick };
}

describe("PeerMirror", () => {
  test("shares the local state at once and on each change", () => {
    const { room, pick } = createMirror();

    pick("select");
    pick("select");

    assert.deepEqual(
      room.presencePatches.map((patch) => patch.mirror),
      [{ tool: "brush" }, { tool: "select" }]
    );
  });

  test("adopts what the followed person shares, now and later", () => {
    const { room, follow, adopted } = createMirror();
    room.addPeer("client-7", {
      profile: { username: "Ada", peerId: "ada" },
      presence: { mirror: { tool: "select" } }
    });
    room.addPeer("client-8", {
      profile: { username: "Bob", peerId: "bob" },
      presence: { mirror: { tool: "erase" } }
    });

    follow.personId = "ada";
    room.patchPeerPresence("client-7", { mirror: { tool: "fill" } });
    room.patchPeerPresence("client-8", { mirror: { tool: "pick" } });

    assert.deepEqual(adopted, ["select", "fill"]);
  });

  test("adopts from the connection of the followed person that shares a state", () => {
    const { room, follow, adopted } = createMirror();
    room.addPeer("scene-tab", { profile: { username: "Ada", peerId: "ada" } });
    room.addPeer("map-tab", {
      profile: { username: "Ada", peerId: "ada" },
      presence: { mirror: { tool: "select" } }
    });

    follow.personId = "ada";

    assert.deepEqual(adopted, ["select"]);
  });

  test("hands back the state held before following once it stops", () => {
    const { room, follow, released } = createMirror();
    room.addPeer("client-7", {
      profile: { username: "Ada", peerId: "ada" },
      presence: { mirror: { tool: "select" } }
    });

    follow.personId = "ada";
    follow.personId = null;
    follow.personId = null;

    assert.deepEqual(released, ["brush"]);
  });

  test("releases when the followed person leaves the room", () => {
    const { room, follow, released } = createMirror();
    room.addPeer("client-7", {
      profile: { username: "Ada", peerId: "ada" },
      presence: { mirror: { tool: "select" } }
    });
    follow.personId = "ada";

    room.removePeer("client-7");

    assert.deepEqual(released, ["brush"]);
  });

  test("reads what any person in the room shares", () => {
    const { room, mirror } = createMirror();
    room.addPeer("client-7", {
      profile: { username: "Ada", peerId: "ada" },
      presence: { mirror: { tool: "select" } }
    });

    assert.deepEqual(
      [mirror.shared("client-7"), mirror.shared("client-9")],
      [{ tool: "select" }, undefined]
    );
  });

  test("adopts the followed state again each time the local document gains content", () => {
    const room = new FakeRoom();
    const follow = new PeerFollow();
    const layers = new Set(["ground"]);
    const arrivals = new Set<() => void>();
    const adopted: string[] = [];
    let layer = "ground";
    function addLayer(
      name: string
    ): void {
      layers.add(name);
      for (const listener of arrivals) {
        listener();
      }
    }
    const mirror = new PeerMirror<ToolState>({
      room,
      follow,
      decode: decodeTool,
      local: {
        read: () => {
          return { tool: layer };
        },
        subscribe: () => () => undefined
      },
      adopt: (state) => {
        adopted.push(state.tool);
        if (layers.has(state.tool)) {
          layer = state.tool;
        }
      },
      release: () => undefined,
      arrivals: (listener) => {
        arrivals.add(listener);

        return () => arrivals.delete(listener);
      }
    });
    room.addPeer("client-7", {
      profile: { username: "Ada", peerId: "ada" },
      presence: { mirror: { tool: "roof" } }
    });

    addLayer("cellar");
    follow.personId = "ada";
    const skipped = layer;
    addLayer("roof");
    const taken = layer;
    follow.personId = null;
    addLayer("attic");
    mirror.dispose();

    assert.deepEqual([skipped, taken], ["ground", "roof"]);
    assert.deepEqual(adopted, ["roof", "roof"]);
    assert.equal(arrivals.size, 0);
  });

  test("adopts nothing once disposed", () => {
    const { room, follow, mirror, adopted } = createMirror();
    room.addPeer("client-7", {
      profile: { username: "Ada", peerId: "ada" }
    });
    follow.personId = "ada";

    mirror.dispose();
    room.patchPeerPresence("client-7", { mirror: { tool: "fill" } });

    assert.deepEqual(adopted, []);
  });
});
