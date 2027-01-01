// Import Third-party Dependencies
import type { FakePeerOptions } from "@jolly-pixel/network/testing";
import { render } from "lit";

// Import Internal Dependencies
import { LogQueue } from "../../../src/feedback/LogQueue.ts";
import type { PresencePeer } from "../../../src/peer/PresencePeer.ts";
import { PeerRoster } from "../../../src/network/PeerRoster.ts";
import type { PeopleFilter } from "../../../src/network/people/PeopleFilter.ts";
import {
  createRoomHarness,
  type RoomHarness
} from "./roomHarness.ts";

// CONSTANTS
export const LOCAL_PROFILE = {
  username: "Ada",
  peerId: "local-peer"
};

export interface RosterHarness extends RoomHarness {
  roster: PeerRoster;
  log: LogQueue;
  peers: () => readonly PresencePeer[];
  join(clientId: string, options?: FakePeerOptions): void;
  leave(clientId: string): void;
}

export function createRosterHarness(
  options: { log?: boolean; people?: PeopleFilter; } = {}
): RosterHarness {
  const harness = createRoomHarness(LOCAL_PROFILE);
  const log = new LogQueue();
  let peers: readonly PresencePeer[] = [];

  const roster = new PeerRoster({
    room: harness.room,
    publish: (next) => {
      peers = next;
    },
    log: options.log === false ? undefined : log,
    people: options.people
  });

  return {
    ...harness,
    roster,
    log,
    peers: () => peers,
    join(clientId, options) {
      harness.addPeer(clientId, options);
      harness.emit("peer-joined", { clientId });
    },
    leave(clientId) {
      harness.removePeer(clientId);
      harness.emit("peer-left", { clientId });
    }
  };
}

export function readMessages(
  log: LogQueue
): string[] {
  return log.entries.map((entry) => {
    const container = document.createElement("div");
    render(entry.content, container);

    return container.textContent?.trim() ?? "";
  });
}
