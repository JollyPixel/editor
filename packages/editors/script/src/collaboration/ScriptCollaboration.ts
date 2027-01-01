// Import Third-party Dependencies
import {
  SCRIPT_CARET_PRESENCE_KEY,
  type ScriptDocument
} from "@jolly-pixel/asset.script/client";
import {
  PresenceChannel,
  type PendingChanges,
  type Room
} from "@jolly-pixel/network/client";
import type { PresencePeer } from "@jolly-pixel/ui";
import {
  PeerRoster,
  PeopleFilter
} from "@jolly-pixel/ui/network";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import { ScriptCaret } from "../text/ScriptCaret.ts";

export interface PeerCaret {
  readonly peer: PresencePeer;
  readonly caret: ScriptCaret;
}

export type ScriptCollaborationEvents = {
  caretsChange: (
    carets: readonly PeerCaret[]
  ) => void;
  peersChange: (
    peers: readonly PresencePeer[]
  ) => void;
};

export interface ScriptCollaborationOptions {
  room: Room;
  document: ScriptDocument;
  pendingChanges: Pick<PendingChanges, "pending" | "on" | "off">;
  /**
   * @default PeopleFilter.page
   */
  people?: PeopleFilter;
}

export class ScriptCollaboration {
  #events = new Emitter<ScriptCollaborationEvents>();
  #document: ScriptDocument;
  #people: PeopleFilter;
  #roster: PeerRoster;
  #channel: PresenceChannel<ScriptCaret | null>;
  #carets = new Map<string, ScriptCaret>();
  #peers: readonly PresencePeer[] = [];
  #pendingChanges: ScriptCollaborationOptions["pendingChanges"];
  #wanted: ScriptCaret | null | undefined;
  #release: () => void;
  #watching = new AbortController();

  #share = (): void => {
    if (this.#wanted !== undefined && this.#pendingChanges.pending === 0) {
      this.#channel.publish(this.#wanted);
    }
  };

  constructor(
    options: ScriptCollaborationOptions
  ) {
    const {
      room,
      document,
      pendingChanges,
      people = PeopleFilter.page
    } = options;

    this.#document = document;
    this.#people = people;
    this.#pendingChanges = pendingChanges;
    pendingChanges.on("settled", this.#share);
    this.#channel = new PresenceChannel<ScriptCaret | null>(room, {
      key: SCRIPT_CARET_PRESENCE_KEY,
      decode: (value) => ScriptCaret.parse(value),
      equals: (left, right) => (
        left === right ||
        (left !== null && right !== null && left.equals(right))
      )
    });
    this.#channel.on("change", ({ clientId, value }) => {
      if (value === undefined || value === null) {
        this.#carets.delete(clientId);
      }
      else {
        this.#carets.set(clientId, value);
      }
      this.#emitCarets();
    });

    for (const [clientId, value] of this.#channel.values) {
      if (value !== null) {
        this.#carets.set(clientId, value);
      }
    }

    this.#roster = new PeerRoster({
      room,
      publish: (peers) => {
        this.#peers = peers;
        this.#events.emit("peersChange", peers);
        this.#emitCarets();
      }
    });
    people.watch(() => this.#emitCarets(), this.#watching.signal);
    this.#release = document.subscribe("change", ({ edit, origin, author }) => {
      if (this.#carets.size === 0) {
        return;
      }
      if (origin !== "load") {
        for (const [clientId, caret] of this.#carets) {
          this.#carets.set(
            clientId,
            caret.follow(edit, clientId === author ? "after" : "before")
          );
        }
      }
      this.#emitCarets();
    });
  }

  get peers(): readonly PresencePeer[] {
    return this.#peers;
  }

  get carets(): readonly PeerCaret[] {
    const carets: PeerCaret[] = [];
    for (const peer of this.#peers) {
      const caret = this.#carets.get(peer.clientId);
      if (
        caret !== undefined &&
        peer.self !== true &&
        this.#people.shows(peer)
      ) {
        carets.push({
          peer,
          caret: caret.clamp(this.#document.text.length)
        });
      }
    }

    return carets;
  }

  publish(
    caret: ScriptCaret | null
  ): void {
    this.#wanted = caret;
    this.#share();
  }

  subscribe<TEvent extends keyof ScriptCollaborationEvents>(
    event: TEvent,
    listener: ScriptCollaborationEvents[TEvent]
  ): () => void {
    return this.#events.subscribe(event, listener);
  }

  dispose(): void {
    this.#release();
    this.#watching.abort();
    this.#pendingChanges.off("settled", this.#share);
    this.#roster.dispose();
    this.#channel.destroy();
    this.#events.removeAllListeners();
  }

  #emitCarets(): void {
    this.#events.emit("caretsChange", this.carets);
  }
}
