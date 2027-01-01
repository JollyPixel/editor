// Import Node.js Dependencies
import type { TestContext } from "node:test";

// Import Third-party Dependencies
import { oggContentFromAudio } from "@jolly-pixel/asset.sound";
import { SoundDocument } from "@jolly-pixel/asset.sound/client";
import {
  PeerFollow,
  PeopleFilter
} from "@jolly-pixel/ui/network";
import {
  FakeGrants,
  FakeNetwork
} from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import { SOUND_CAPABILITY_TABLE } from "#src/access/SoundAccess.ts";
import { SoundCollaboration } from "#src/collaboration/SoundCollaboration.ts";
import { SoundPlayer } from "#src/player/SoundPlayer.ts";
import { Chime } from "#src/seed/Chime.ts";
import { LiveSettings } from "#src/settings/LiveSettings.ts";
import { FakeAudioContext } from "./FakeAudioContext.ts";

// CONSTANTS
const kStepMs = 10;
const kChimeBytes = await oggContentFromAudio(new Chime().waveFile());
export const OTHER_SOUND = new Uint8Array([0x4F, 0x67, 0x67, 0x53, 0x00]);

export type Listener = Awaited<ReturnType<typeof connect>>;

export async function followingPlayer(
  context = new FakeAudioContext(),
  bytes: Uint8Array | null = kChimeBytes
) {
  const player = new SoundPlayer(context.asAudioContext());
  const document = new SoundDocument();
  if (bytes !== null) {
    document.load(bytes);
  }
  const access = new FakeGrants(SOUND_CAPABILITY_TABLE);
  const settings = new LiveSettings(document, access);
  await player.follow(settings);

  return {
    context,
    document,
    access,
    settings,
    player
  };
}

export async function connect(
  network = new FakeNetwork(),
  clientId = "alice"
) {
  const room = network.connect(clientId);
  const following = await followingPlayer();
  const follow = new PeerFollow();
  const people = new PeopleFilter();

  return {
    ...following,
    room,
    follow,
    people,
    collaboration: new SoundCollaboration({
      room,
      player: following.player,
      follow,
      people
    })
  };
}

export async function gather(
  t: TestContext,
  ...clientIds: string[]
) {
  const network = new FakeNetwork();
  const listeners: Listener[] = [];
  async function join(
    clientId: string
  ): Promise<Listener> {
    const listener = await connect(network, clientId);
    listeners.push(listener);

    return listener;
  }
  for (const clientId of clientIds) {
    await join(clientId);
  }
  t.mock.timers.enable({
    apis: ["Date", "setInterval"],
    now: 1_000
  });

  return {
    listeners,
    join,
    advance: (milliseconds: number) => {
      for (let passed = 0; passed < milliseconds; passed += kStepMs) {
        for (const { context } of listeners) {
          if (context.state === "running") {
            context.currentTime = Math.round(
              (context.currentTime + kStepMs / 1000) * 1e6
            ) / 1e6;
          }
        }
        t.mock.timers.tick(kStepMs);
      }
    }
  };
}

export function nextSound(
  player: SoundPlayer
): Promise<void> {
  return new Promise((resolve) => {
    const unsubscribe = player.subscribe("sound", () => {
      unsubscribe();
      resolve();
    });
  });
}
