// Import Third-party Dependencies
import type {
  PeerListSource,
  PresenceStack
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/context-menu";
import { personKey } from "@jolly-pixel/ui/network";

// Import Internal Dependencies
import type { PeerFollow } from "./PeerFollow.ts";

// CONSTANTS
const kInEyeAction = "in-eye";

export function offerInEye(
  element: PresenceStack,
  source: PeerListSource,
  follow: PeerFollow
): () => void {
  const offering = new AbortController();
  let menu: HTMLElementTagNameMap["jolly-context-menu"] | null = null;
  let chosen: string | null = null;

  element.addEventListener("jolly-peer-context-request", (event) => {
    const { clientId, x, y } = event.detail;
    const peer = source.peers.find((listed) => listed.clientId === clientId);
    if (peer === undefined || peer.self || !follow.offersInEye) {
      return;
    }

    if (menu === null) {
      menu = document.createElement("jolly-context-menu");
      menu.label = "Person actions";
      menu.items = [{
        id: kInEyeAction,
        label: "In-eye",
        icon: "eye"
      }];
      menu.addEventListener("jolly-context-action", () => {
        if (chosen !== null) {
          follow.startInEye(chosen);
        }
      });
      element.after(menu);
    }
    chosen = personKey(peer);
    menu.openAt(x, y);
  }, { signal: offering.signal });

  return () => {
    offering.abort();
    menu?.remove();
  };
}
