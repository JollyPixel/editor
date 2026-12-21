// Import Node.js Dependencies
import type { TestContext } from "node:test";

// Import Third-party Dependencies
import { PeerFollow } from "@jolly-pixel/editor.host";
import type { SoundDocument } from "@jolly-pixel/asset.sound/client";
import type {
  FakeNetwork,
  FakeRoom
} from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import { SoundCollaboration } from "#src/collaboration/SoundCollaboration.ts";
import type { SoundPlayer } from "#src/player/SoundPlayer.ts";
import type { LiveSettings } from "#src/settings/LiveSettings.ts";
import type { FakeAudioContext } from "./FakeAudioContext.ts";
import { followingPlayer } from "./followingPlayer.ts";
import type { TestSoundAccess } from "./soundAccess.ts";

// CONSTANTS
const kStepMs = 10;

export interface Listener {
  room: FakeRoom;
  context: FakeAudioContext;
  document: SoundDocument;
  access: TestSoundAccess;
  settings: LiveSettings;
  player: SoundPlayer;
  follow: PeerFollow;
  collaboration: SoundCollaboration;
}

export async function connect(
  network: FakeNetwork,
  clientId: string
): Promise<Listener> {
  const room = network.connect(clientId);
  const {
    context,
    document,
    access,
    settings,
    player
  } = await followingPlayer();
  const follow = new PeerFollow();
  const collaboration = new SoundCollaboration({
    room,
    player,
    follow
  });

  return {
    room,
    context,
    document,
    access,
    settings,
    player,
    follow,
    collaboration
  };
}

export function clock(
  t: TestContext,
  listeners: Listener[]
): (milliseconds: number) => void {
  t.mock.timers.enable({
    apis: ["Date", "setInterval"],
    now: 1_000
  });

  return (milliseconds) => {
    for (let passed = 0; passed < milliseconds; passed += kStepMs) {
      const step = Math.min(kStepMs, milliseconds - passed);
      for (const { context } of listeners) {
        if (context.state === "running") {
          context.currentTime = Math.round(
            (context.currentTime + step / 1000) * 1e6
          ) / 1e6;
        }
      }
      t.mock.timers.tick(step);
    }
  };
}
