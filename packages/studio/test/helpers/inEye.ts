// Import Third-party Dependencies
import { NotificationQueue } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { CatalogPresence } from "../../src/catalog/CatalogPresence.ts";
import { InEye } from "../../src/shell/following/InEye.ts";
import type { EditorTabOpenOptions } from "../../src/tabs/EditorTabs.ts";
import { ChatRoom } from "./chatRoom.ts";

export class InEyeFixture implements Disposable {
  readonly room = new ChatRoom();
  readonly presence = new CatalogPresence(this.room);
  readonly log: string[] = [];
  readonly titles: string[] = [];
  readonly open = new Set<string>(["studio:home"]);
  readonly unsynced = new Set<string>();
  readonly inEye: InEye;
  #active = "studio:home";

  constructor() {
    const { open, unsynced, log } = this;
    const notifications = new NotificationQueue();
    this.presence.showTabs([], this.#active);
    this.inEye = new InEye(
      this.presence,
      {
        tabs: Object.defineProperty({
          active: "",
          has: (id: string) => open.has(id) && !id.startsWith("studio:"),
          holds: (id: string) => open.has(id),
          viewUnsynced: (id: string) => unsynced.has(id),
          close: (id: string) => {
            log.push(`close ${id}`);

            return open.delete(id);
          }
        }, "active", { get: () => this.#active }),
        canOpen: (assetId) => assetId !== "secret-1",
        openAsset: async(assetId, options: Pick<EditorTabOpenOptions, "evicts"> = {}) => {
          this.#show(assetId);
          log.push(options.evicts === false ? `open ${assetId}` : `open ${assetId} evicting`);

          return true;
        },
        followPeer: (assetId, personId) => log.push(`follow ${assetId} ${personId}`)
      },
      {
        notify: (init) => {
          this.titles.push(init.title);

          return notifications.notify(init);
        }
      },
      (placeId, section) => {
        this.#show(placeId);
        log.push(section === null ? `place ${placeId}` : `place ${placeId} ${section}`);
      }
    );
  }

  takeLog(): string[] {
    return this.log.splice(0);
  }

  [Symbol.dispose](): void {
    this.inEye.dispose();
    this.presence.dispose();
  }

  #show(
    id: string
  ): void {
    this.open.add(id);
    this.#active = id;
  }
}
