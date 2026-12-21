// Import Third-party Dependencies
import type { ContextMenuItem } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { assetOpenEvent } from "../assets/assetOpen.ts";
import { inEyeStartEvent } from "../following/inEyeStart.ts";
import type { OpenedEditors } from "./OpenedEditors.ts";

// CONSTANTS
const kOpenedAction = "opened-editors";
const kJoinAction = "join-active";
const kInEyeAction = "in-eye";
const kOffline = "Offline";

export interface PersonMenuSubject {
  personId: string;
  online: boolean;
  watchesViewer: boolean;
}

export interface PersonMenuHost {
  dispatchEvent(event: Event): boolean;
  showOpenedEditors(): void;
}

export class PersonMenu {
  readonly entries: readonly ContextMenuItem[];
  readonly joinable: string | null;
  #personId: string;

  constructor(
    subject: PersonMenuSubject,
    editors: OpenedEditors
  ) {
    const { personId, online, watchesViewer } = subject;
    let joinRefusal: string | null = null;
    if (editors.activeUnreadable) {
      joinRefusal = "No access";
    }
    else if (editors.active === null) {
      joinRefusal = editors.place === null ?
        "Not in an editor" :
        `On ${editors.place}`;
    }
    const refusals = online ?
      {
        opened: null,
        join: joinRefusal,
        inEye: watchesViewer ? "Is watching you" : null
      } :
      {
        opened: kOffline,
        join: kOffline,
        inEye: kOffline
      };

    this.#personId = personId;
    this.joinable = refusals.join === null ?
      editors.active?.assetId ?? null :
      null;
    const entries: Array<[ContextMenuItem, string | null]> = [
      [
        {
          id: kOpenedAction,
          label: "Opened editors…"
        },
        refusals.opened
      ],
      [
        {
          id: kJoinAction,
          label: "Join active editor"
        },
        refusals.join
      ],
      [
        {
          id: kInEyeAction,
          label: "In-eye",
          icon: "eye"
        },
        refusals.inEye
      ]
    ];
    this.entries = entries.map(([entry, refusal]) => {
      return {
        ...entry,
        label: refusal === null ? entry.label : `${entry.label} · ${refusal}`,
        disabled: refusal !== null
      };
    });
  }

  run(
    actionId: string,
    host: PersonMenuHost
  ): boolean {
    switch (actionId) {
      case kOpenedAction:
        host.showOpenedEditors();

        return true;
      case kJoinAction:
        if (this.joinable !== null) {
          host.dispatchEvent(assetOpenEvent(this.joinable, {
            joinPeer: this.#personId
          }));
        }

        return true;
      case kInEyeAction:
        host.dispatchEvent(inEyeStartEvent(this.#personId));

        return true;
      default:
        return false;
    }
  }
}
