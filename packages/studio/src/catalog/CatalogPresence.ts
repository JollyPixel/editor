// Import Third-party Dependencies
import type {
  PresenceChannel,
  Room
} from "@jolly-pixel/network/client";
import {
  openAssets,
  type OpenAssets
} from "@jolly-pixel/server";
import { openAssetsChannel } from "@jolly-pixel/server/client";
import {
  localPeer,
  personKey,
  toPresencePeer
} from "@jolly-pixel/ui/network";

// Import Internal Dependencies
import {
  AssetOccupancy,
  type AssetVisit
} from "./AssetOccupancy.ts";
import { People } from "./People.ts";
import { Whereabouts } from "./Whereabouts.ts";

// CONSTANTS
export const CATALOG_PRESENCE_CHANGE = "change";

export class CatalogPresence extends EventTarget implements Disposable {
  #room: Room;
  #channel: PresenceChannel<OpenAssets>;
  #occupancy = AssetOccupancy.EMPTY;
  #people: People;
  #shown: readonly string[] = [];
  #active: string | null = null;
  #section: string | null = null;
  #now: () => number;
  #activeAt = 0;
  #watching: string | null = null;
  #dismissed = new Set<string>();

  constructor(
    room: Room,
    now: () => number = Date.now
  ) {
    super();
    this.#room = room;
    this.#now = now;
    this.#people = new People(personKey(localPeer(room)));
    this.#channel = openAssetsChannel(room);
    this.#channel.on("change", this.#refresh);
    room.on("peer-profile", this.#refresh);
    this.#refresh();
  }

  get occupancy(): AssetOccupancy {
    return this.#occupancy;
  }

  get people(): People {
    return this.#people;
  }

  get watching(): string | null {
    return this.#watching;
  }

  watch(
    personId: string | null
  ): void {
    if (personId !== this.#watching) {
      this.#watching = personId;
      this.#publish();
    }
  }

  dismiss(
    personId: string
  ): void {
    if (!this.#dismissed.has(personId)) {
      this.#dismissed.add(personId);
      this.#publish();
    }
  }

  shows(
    assetId: string
  ): boolean {
    return this.#shown.includes(assetId);
  }

  showTabs(
    assetIds: readonly string[],
    active: string,
    section: string | null = null
  ): void {
    if (
      active !== this.#active ||
      section !== this.#section ||
      assetIds.length !== this.#shown.length ||
      assetIds.some((assetId, index) => assetId !== this.#shown[index])
    ) {
      this.#shown = [...assetIds];
      this.#active = active;
      this.#section = section;
      this.takeAttention();
    }
  }

  takeAttention(): void {
    if (this.#active !== null) {
      this.#activeAt = this.#now();
      this.#publish();
    }
  }

  #publish(): void {
    const active = this.#active;
    if (active === null) {
      return;
    }

    const focused = this.#shown.includes(active) ? active : null;
    this.#channel.publish(openAssets(this.#shown, focused, {
      place: active,
      section: this.#section,
      activeAt: this.#activeAt,
      watching: this.#watching,
      dismissed: this.#dismissed
    }));
  }

  dispose(): void {
    this.#channel.off("change", this.#refresh);
    this.#room.off("peer-profile", this.#refresh);
    this.#channel.destroy();
  }

  [Symbol.dispose](): void {
    this.dispose();
  }

  readonly #refresh = (): void => {
    const local = this.#people.localId;
    const visits: AssetVisit[] = [];
    const byPerson = new Map<string, AssetVisit[]>();
    for (const [clientId, assets] of this.#channel.values) {
      const member = this.#room.peers.get(clientId);
      if (member === undefined) {
        continue;
      }

      const peer = toPresencePeer(member);
      const key = personKey(peer);
      if (key !== local) {
        visits.push([peer, assets]);
        byPerson.set(key, [...byPerson.get(key) ?? [], [peer, assets]]);
      }
    }
    this.#occupancy = new AssetOccupancy(visits);
    this.#people = new People(local, Array.from(
      byPerson.values(),
      (connections) => new Whereabouts(
        connections[0][0],
        connections.map(([, assets]) => assets)
      )
    ));
    this.dispatchEvent(new Event(CATALOG_PRESENCE_CHANGE));

    const before = this.#dismissed.size;
    for (const personId of [...this.#dismissed]) {
      if (!this.#people.watchesLocal(personId)) {
        this.#dismissed.delete(personId);
      }
    }
    if (this.#dismissed.size < before) {
      this.#publish();
    }
  };
}
