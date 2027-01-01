// Import Node.js Dependencies
import type { Duplex } from "node:stream";

// Import Third-party Dependencies
import { asksAsGuest } from "@jolly-pixel/accounts";
import {
  GuestsFullError,
  type GuestEntry,
  type Guests,
  type Requester
} from "@jolly-pixel/accounts/node";
import { AssetRoom } from "@jolly-pixel/asset";
import { CATALOG_ROOM } from "@jolly-pixel/asset-server";

// CONSTANTS
const kDefaultMaxConnections = 500;
const kFullResponse = [
  "HTTP/1.1 503 Service Unavailable",
  "Connection: close",
  "Content-Length: 0",
  "",
  ""
].join("\r\n");

export interface ProjectGuestsOptions {
  guests: Pick<Guests, "enter">;
  /**
   * @default 500
   */
  maxConnections?: number;
}

export class ProjectGuests {
  #guests: Pick<Guests, "enter">;
  #maxConnections: number;
  #sockets = new Set<Duplex>();

  constructor(
    options: ProjectGuestsOptions
  ) {
    this.#guests = options.guests;
    this.#maxConnections = options.maxConnections ?? kDefaultMaxConnections;
  }

  enter(
    requester: Requester
  ): GuestEntry {
    const entry = this.#guests.enter(requester);
    if (this.#full) {
      throw new GuestsFullError();
    }

    return entry;
  }

  admits(
    room: string
  ): boolean {
    return room === CATALOG_ROOM || AssetRoom.parse(room) !== null;
  }

  claimPlace(
    url: string,
    socket: Duplex
  ): boolean {
    if (!asksAsGuest(url)) {
      return true;
    }
    if (this.#full) {
      socket.end(kFullResponse);

      return false;
    }
    this.#sockets.add(socket);
    socket.once("close", () => this.#sockets.delete(socket));

    return true;
  }

  disconnect(): void {
    for (const socket of this.#sockets) {
      socket.destroy();
    }
  }

  get #full(): boolean {
    return this.#sockets.size >= this.#maxConnections;
  }
}
