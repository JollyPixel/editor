// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  afterEach,
  beforeEach,
  describe,
  mock,
  test
} from "node:test";

// Import Third-party Dependencies
import { PeerFollow } from "@jolly-pixel/editor.host";
import { FakeRoom } from "@jolly-pixel/network/testing";
import type {
  CanvasFraming,
  Mode,
  ViewportEvent
} from "@jolly-pixel/pixel-draw.renderer";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import {
  ViewMirror,
  type MirroredCanvas,
  type MirroredPanel,
  type PixelArtViewState
} from "../../../page/src/collaboration/ViewMirror.ts";

class FakeCanvas implements MirroredCanvas {
  readonly viewEvents = new Emitter<ViewportEvent>();
  readonly unavailableModes = new Set<Mode>();
  mode: Mode = "paint";
  #framing: CanvasFraming = {
    center: { x: 8, y: 8 },
    zoom: 4
  };

  get framing(): CanvasFraming {
    return this.#framing;
  }

  set framing(
    value: CanvasFraming
  ) {
    this.#framing = value;
    this.viewEvents.emit("changed");
  }
}

class FakePanel extends EventTarget implements MirroredPanel {
  readonly disabled = new Set<string>();
  readonly canvases = new Map([
    ["grass", new FakeCanvas()],
    ["stone", new FakeCanvas()]
  ]);
  #active = "grass";

  get textures() {
    return [...this.canvases.keys()].map((id) => {
      return { id, disabled: this.disabled.has(id) };
    });
  }

  get canvasManager(): FakeCanvas | null {
    return this.canvases.get(this.#active) ?? null;
  }

  get activeTextureId(): string | null {
    return this.#active;
  }

  set activeTextureId(
    id: string
  ) {
    this.#active = id;
    this.dispatchEvent(new Event("texture-change"));
  }
}

interface MirrorHarness {
  room: FakeRoom;
  panel: FakePanel;
  grass: FakeCanvas;
  stone: FakeCanvas;
  mirror: ViewMirror;
}

function mirrored(): MirrorHarness {
  const room = new FakeRoom();
  const panel = new FakePanel();
  const [grass, stone] = [...panel.canvases.values()];
  const mirror = new ViewMirror({ room, panel });

  return { room, panel, grass, stone, mirror };
}

function ada(
  room: FakeRoom,
  view: Partial<NonNullable<PixelArtViewState>>
): void {
  const shared = {
    texture: "stone",
    center: { x: 2, y: 3 },
    zoom: 16,
    mode: "select",
    ...view
  };
  if (room.peers.has("client-7")) {
    room.patchPeerPresence("client-7", { mirror: shared });
  }
  else {
    room.addPeer("client-7", {
      profile: { username: "Ada", peerId: "ada" },
      presence: { mirror: shared }
    });
  }
}

describe("ViewMirror", () => {
  beforeEach(() => {
    mock.timers.enable({ apis: ["setTimeout"] });
  });

  afterEach(() => {
    PeerFollow.page.personId = null;
    mock.timers.reset();
  });

  test("shares the texture, framing and tool, a burst of view changes once", () => {
    const { room, grass, mirror } = mirrored();

    grass.framing = {
      center: { x: 1, y: 1 },
      zoom: 8
    };
    grass.framing = {
      center: { x: 2, y: 1 },
      zoom: 8
    };
    mock.timers.tick(50);
    grass.mode = "erase";
    mirror.share();
    mirror.dispose();

    assert.deepEqual(room.presencePatches.map((patch) => patch.mirror), [
      { texture: "grass", center: { x: 8, y: 8 }, zoom: 4, mode: "paint" },
      { texture: "grass", center: { x: 2, y: 1 }, zoom: 8, mode: "paint" },
      { texture: "grass", center: { x: 2, y: 1 }, zoom: 8, mode: "erase" }
    ]);
  });

  test("shares the view of the texture that becomes active", () => {
    const { room, panel, stone, mirror } = mirrored();

    panel.activeTextureId = "stone";
    stone.framing = {
      center: { x: 5, y: 5 },
      zoom: 2
    };
    mock.timers.tick(50);
    mirror.dispose();

    assert.deepEqual(
      room.presencePatches.at(-1)?.mirror,
      { texture: "stone", center: { x: 5, y: 5 }, zoom: 2, mode: "paint" }
    );
  });

  test("takes the followed person's texture, framing and tool, then gives the tool back", () => {
    const { room, panel, grass, stone, mirror } = mirrored();
    ada(room, {});

    PeerFollow.page.personId = "ada";
    const adopted = [panel.activeTextureId, stone.framing, stone.mode];
    ada(room, { texture: "grass", zoom: 6 });
    PeerFollow.page.personId = null;
    mirror.dispose();

    assert.deepEqual(adopted, [
      "stone",
      { center: { x: 2, y: 3 }, zoom: 16 },
      "select"
    ]);
    assert.deepEqual(
      [panel.activeTextureId, grass.framing, grass.mode],
      ["grass", { center: { x: 2, y: 3 }, zoom: 6 }, "paint"]
    );
  });

  test("stays put when they are on a texture that is not open here or use a tool that is unavailable", () => {
    const { room, panel, grass, mirror } = mirrored();
    grass.unavailableModes.add("uv");
    ada(room, { texture: "lava" });

    PeerFollow.page.personId = "ada";
    const unknownTexture = [panel.activeTextureId, grass.framing.zoom];
    panel.disabled.add("stone");
    ada(room, { texture: "stone" });
    assert.equal(panel.activeTextureId, "grass");
    ada(room, { texture: "grass", mode: "uv" });
    mirror.dispose();

    assert.deepEqual(unknownTexture, ["grass", 4]);
    assert.deepEqual([grass.framing.zoom, grass.mode], [16, "paint"]);
  });

  test("showPeer goes to a person's view once and keeps the local tool", () => {
    const { room, panel, stone, mirror } = mirrored();
    ada(room, {});

    mirror.showPeer("client-7");
    ada(room, { zoom: 2 });
    mirror.dispose();

    assert.deepEqual(
      [panel.activeTextureId, stone.framing.zoom, stone.mode],
      ["stone", 16, "paint"]
    );
  });

  test("tells the shell the view is mirrored until it is disposed", () => {
    const { mirror } = mirrored();
    const mirroring = PeerFollow.page.mirrors;
    mirror.dispose();

    assert.deepEqual([mirroring, PeerFollow.page.mirrors], [true, false]);
  });
});
