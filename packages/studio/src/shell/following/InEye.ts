// Import Third-party Dependencies
import type {
  Notifier,
  PresencePeer
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import {
  CATALOG_PRESENCE_CHANGE,
  type CatalogPresence
} from "../../catalog/CatalogPresence.ts";
import type { Whereabouts } from "../../catalog/Whereabouts.ts";
import type {
  EditorTabOpenOptions,
  EditorTabs
} from "../../tabs/EditorTabs.ts";
import {
  destinationStatus,
  destinationToward,
  playingAt,
  type AssetDestination,
  type Destination
} from "./Destination.ts";

// CONSTANTS
export const IN_EYE_CHANGE = "change";

export interface InEyeStudio {
  readonly tabs: Pick<
    EditorTabs,
    "has" | "holds" | "close" | "active" | "viewUnsynced"
  >;
  canOpen(assetId: string): boolean;
  openAsset(
    assetId: string,
    options?: Pick<EditorTabOpenOptions, "evicts">
  ): Promise<boolean>;
  followPeer(
    assetId: string,
    personId: string | null
  ): void;
}

export type InEyePlaceOpen = (placeId: string, section: string | null) => void;

export interface InEyeView {
  readonly peer: PresencePeer;
  readonly through: PresencePeer | null;
  readonly status: string | null;
  readonly playing: boolean;
}

export class InEye extends EventTarget implements Disposable {
  #presence: CatalogPresence;
  #studio: InEyeStudio;
  #notifications: Notifier;
  #openPlace: InEyePlaceOpen;
  #view: InEyeView | null = null;
  #following: AssetDestination | null = null;
  #opened = new Set<string>();

  constructor(
    presence: CatalogPresence,
    studio: InEyeStudio,
    notifications: Notifier,
    openPlace: InEyePlaceOpen
  ) {
    super();
    this.#openPlace = openPlace;
    this.#presence = presence;
    this.#studio = studio;
    this.#notifications = notifications;
    presence.addEventListener(CATALOG_PRESENCE_CHANGE, this.#sync);
  }

  get view(): InEyeView | null {
    return this.#view;
  }

  start(
    personId: string
  ): boolean {
    const { people } = this.#presence;
    const person = people.whereabouts(personId);
    if (personId === people.localId || person === null) {
      return false;
    }
    if (people.watchesLocal(personId)) {
      this.#notifications.notify({
        tone: "info",
        title: `${person.peer.displayName} is watching you.`
      });

      return false;
    }

    this.#release();
    this.#presence.watch(personId);
    this.#sync();

    return true;
  }

  stop(): void {
    if (this.#presence.watching === null) {
      return;
    }

    this.#release();
    this.#presence.watch(null);
    this.#view = null;
    this.dispatchEvent(new Event(IN_EYE_CHANGE));
  }

  refresh(): void {
    this.#sync();
  }

  dispose(): void {
    this.#presence.removeEventListener(CATALOG_PRESENCE_CHANGE, this.#sync);
    this.stop();
  }

  [Symbol.dispose](): void {
    this.dispose();
  }

  #release(): void {
    const { tabs } = this.#studio;
    if (this.#following !== null) {
      this.#studio.followPeer(this.#following.assetId, null);
    }
    for (const assetId of this.#opened) {
      if (assetId !== tabs.active) {
        tabs.close(assetId);
      }
    }
    this.#following = null;
    this.#opened.clear();
  }

  #end(
    title: string
  ): void {
    this.stop();
    this.#notifications.notify({
      tone: "info",
      title
    });
  }

  readonly #sync = (): void => {
    const personId = this.#presence.watching;
    if (personId === null) {
      return;
    }

    const { people } = this.#presence;
    const trail = people.trail(personId);
    const person = trail.at(0);
    const last = trail.at(-1);
    const name = this.#view?.peer.displayName ?? "The person you watched";
    if (person === undefined || last === undefined) {
      this.#end(`${name} went offline.`);

      return;
    }

    const { localId } = people;
    const stopper = trail.find((whereabouts) => whereabouts.dismissed.includes(localId));
    if (stopper !== undefined) {
      this.#end(`${stopper.peer.displayName} stopped you from watching.`);

      return;
    }
    if (last.watching === localId) {
      this.#end(`${last.peer.displayName} is now watching you.`);

      return;
    }

    const destination = destinationToward(
      last,
      (assetId) => this.#studio.canOpen(assetId)
    );
    this.#go(destination);
    this.#closeLeft(last);
    this.#view = {
      peer: person.peer,
      through: last === person ? null : last.peer,
      status: destinationStatus(
        destination,
        (assetId) => this.#studio.tabs.viewUnsynced(assetId)
      ),
      playing: playingAt(destination)
    };
    this.dispatchEvent(new Event(IN_EYE_CHANGE));
  };

  #go(
    destination: Destination
  ): void {
    const { tabs } = this.#studio;
    const target = destination.type === "asset" ? destination : null;
    const previous = this.#following;
    if (previous !== null && previous.assetId !== target?.assetId) {
      this.#studio.followPeer(previous.assetId, null);
    }
    const unmoved = previous !== null &&
      previous.assetId === target?.assetId &&
      previous.driverId === target.driverId;
    const following = unmoved ? previous : target;
    this.#following = following;
    if (destination.type === "place") {
      const { placeId, section } = destination;
      if (!tabs.holds(placeId)) {
        this.#opened.add(placeId);
      }
      this.#openPlace(placeId, section);
    }
    if (following === null || (unmoved && tabs.active === following.assetId)) {
      return;
    }

    const { assetId, driverId } = following;
    if (!tabs.holds(assetId)) {
      this.#opened.add(assetId);
    }
    void this.#studio.openAsset(assetId, { evicts: false }).then((opened) => {
      if (opened && this.#following === following) {
        this.#studio.followPeer(assetId, driverId);
      }
    });
  }

  #closeLeft(
    driver: Whereabouts
  ): void {
    const { tabs } = this.#studio;
    for (const assetId of this.#opened) {
      if (
        tabs.has(assetId) &&
        assetId !== tabs.active &&
        assetId !== this.#following?.assetId &&
        !driver.open.includes(assetId)
      ) {
        tabs.close(assetId);
        this.#opened.delete(assetId);
      }
    }
  }
}
