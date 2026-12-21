// Import Third-party Dependencies
import { OPEN_ASSETS_KEY } from "@jolly-pixel/server";
import { NotificationQueue } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { CatalogPresence } from "../../src/catalog/CatalogPresence.ts";
import {
  InEye,
  type InEyeStudio
} from "../../src/shell/following/InEye.ts";
import type { EditorTabOpenOptions } from "../../src/tabs/EditorTabs.ts";
import {
  chatRoomHarness,
  type ChatRoomHarness
} from "./chatRoom.ts";

class FakeTabs {
  readonly log: string[];
  readonly open = new Set<string>();
  readonly pages = new Set<string>();
  readonly unsynced = new Set<string>();
  active = "studio:home";

  constructor(
    log: string[]
  ) {
    this.log = log;
  }

  has(
    id: string
  ): boolean {
    return this.open.has(id);
  }

  holds(
    id: string
  ): boolean {
    return id === "studio:home" || this.open.has(id) || this.pages.has(id);
  }

  viewUnsynced(
    id: string
  ): boolean {
    return this.unsynced.has(id);
  }

  close(
    id: string
  ): boolean {
    this.log.push(`close ${id}`);
    const page = this.pages.delete(id);

    return this.open.delete(id) || page;
  }
}

export class FakeStudio implements InEyeStudio {
  readonly log: string[] = [];
  readonly tabs = new FakeTabs(this.log);
  readonly refused = new Set<string>();

  get open(): Set<string> {
    return this.tabs.open;
  }

  get unsynced(): Set<string> {
    return this.tabs.unsynced;
  }

  canOpen(
    assetId: string
  ): boolean {
    return !this.refused.has(assetId);
  }

  async openAsset(
    assetId: string,
    options: Pick<EditorTabOpenOptions, "evicts"> = {}
  ): Promise<boolean> {
    this.tabs.open.add(assetId);
    this.tabs.active = assetId;
    this.log.push(options.evicts === false ? `open ${assetId}` : `open ${assetId} evicting`);

    return true;
  }

  followPeer(
    assetId: string,
    personId: string | null
  ): void {
    this.log.push(`follow ${assetId} ${personId}`);
  }
}

export interface InEyeFixture extends Disposable {
  harness: ChatRoomHarness;
  presence: CatalogPresence;
  studio: FakeStudio;
  notifications: NotificationQueue;
  inEye: InEye;
}

export function inEyeFixture(): InEyeFixture {
  const harness = chatRoomHarness("write", { username: "Ada", peerId: "ada" });
  const presence = new CatalogPresence(harness.room);
  presence.showTabs([], "studio:home");
  const studio = new FakeStudio();
  const notifications = new NotificationQueue();
  const inEye = new InEye(
    presence,
    studio,
    notifications,
    (placeId, section) => {
      studio.tabs.active = placeId;
      if (placeId !== "studio:home") {
        studio.tabs.pages.add(placeId);
      }
      studio.log.push(section === null ? `place ${placeId}` : `place ${placeId} ${section}`);
    }
  );

  return {
    harness,
    presence,
    studio,
    notifications,
    inEye,
    [Symbol.dispose]: () => {
      inEye.dispose();
      presence.dispose();
      notifications.dispose();
    }
  };
}

export function bob(
  harness: ChatRoomHarness,
  assets: Record<string, unknown>
): void {
  harness.patchPresence("bob-1", {
    [OPEN_ASSETS_KEY]: assets
  });
}
