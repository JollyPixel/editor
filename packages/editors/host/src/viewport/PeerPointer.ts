// Import Third-party Dependencies
import {
  PresenceChannel,
  type PresenceChange,
  type Room
} from "@jolly-pixel/network/client";
import {
  peerProfileColor,
  toPresencePeer
} from "@jolly-pixel/ui/network";
import * as z from "zod/mini";

// Import Internal Dependencies
import type { FollowedPeer } from "../shell/FollowedPeer.ts";
import type { PeerWatchers } from "../shell/PeerWatchers.ts";

// CONSTANTS
const kPresenceKey = "pointer";
const kThrottleMs = 50;
const kPointSchema = z.nullable(z.object({
  x: z.number(),
  y: z.number()
}));
const kArrow = "<svg width=\"16\" height=\"16\" viewBox=\"0 0 16 16\" aria-hidden=\"true\">" +
  "<path d=\"M1 1l4.6 13 2.2-5.2L13 6.6z\" fill=\"currentColor\" stroke=\"#fff\"/></svg>";
const kCursorStyle = "position:fixed;z-index:2147483647;top:0;left:0;" +
  "display:flex;align-items:flex-start;pointer-events:none;" +
  "transition:transform 60ms linear;";
const kLabelStyle = "margin:12px 0 0 -2px;padding:1px 6px;border-radius:8px;" +
  "color:#fff;font-size:11px;line-height:16px;white-space:nowrap;";

export type PeerPointerPoint = z.output<typeof kPointSchema>;

export interface PeerPointerOptions {
  room: Room;
  surface: HTMLElement;
  followed: FollowedPeer;
  watchers: Pick<PeerWatchers, "watched" | "watch">;
}

export class PeerPointer {
  #room: Room;
  #surface: HTMLElement;
  #channel: PresenceChannel<PeerPointerPoint>;
  #clientId: string | null = null;
  #cursor: HTMLElement | null = null;
  #sentAt = 0;
  #unsent: PeerPointerPoint = null;
  #local: PeerPointerPoint = null;
  #watchers: PeerPointerOptions["watchers"];
  #timer: ReturnType<typeof setTimeout> | null = null;
  #pointing = new AbortController();

  constructor(
    options: PeerPointerOptions
  ) {
    const { room, surface, followed, watchers } = options;
    const { signal } = this.#pointing;
    this.#room = room;
    this.#surface = surface;
    this.#watchers = watchers;
    this.#channel = new PresenceChannel(room, {
      key: kPresenceKey,
      decode: kPointSchema,
      equals: (left, right) => left?.x === right?.x && left?.y === right?.y
    });
    this.#channel.on("change", this.#onPeerChange);
    surface.addEventListener("pointermove", this.#onMove, { signal });
    surface.addEventListener("pointerleave", this.#onLeave, { signal });
    followed.watch((clientId) => {
      this.#clientId = clientId;
      this.#draw();
    }, signal);
    watchers.watch(() => {
      if (!watchers.watched && this.#channel.published !== undefined) {
        this.#publish(null);
      }
      else if (watchers.watched && this.#local !== null) {
        this.#publish(this.#local);
      }
    }, signal);
  }

  dispose(): void {
    this.#pointing.abort();
    if (this.#timer !== null) {
      clearTimeout(this.#timer);
    }
    this.#channel.off("change", this.#onPeerChange);
    this.#channel.destroy();
    this.#erase();
  }

  #erase(): void {
    this.#cursor?.remove();
    this.#cursor = null;
  }

  readonly #onMove = (
    event: PointerEvent
  ): void => {
    const { left, top, width, height } = this.#surface.getBoundingClientRect();
    if (width <= 0 || height <= 0) {
      return;
    }

    this.#report({
      x: ((event.clientX - left) / width * 2 - 1) * width / height,
      y: 1 - (event.clientY - top) / height * 2
    });
  };

  readonly #onLeave = (): void => {
    this.#report(null);
  };

  #report(
    point: PeerPointerPoint
  ): void {
    this.#local = point;
    if (!this.#watchers.watched) {
      return;
    }

    const wait = kThrottleMs - (Date.now() - this.#sentAt);
    if (point === null || wait <= 0) {
      this.#publish(point);

      return;
    }

    this.#unsent = point;
    this.#timer ??= setTimeout(() => this.#publish(this.#unsent), wait);
  }

  #publish(
    point: PeerPointerPoint
  ): void {
    if (this.#timer !== null) {
      clearTimeout(this.#timer);
      this.#timer = null;
    }
    this.#unsent = null;
    if (this.#channel.publish(point)) {
      this.#sentAt = Date.now();
    }
  }

  readonly #onPeerChange = (
    change: PresenceChange<PeerPointerPoint>
  ): void => {
    if (change.clientId === this.#clientId) {
      this.#draw();
    }
  };

  #draw(): void {
    const clientId = this.#clientId;
    const point = clientId === null ?
      null :
      this.#channel.values.get(clientId) ?? null;
    const member = clientId === null ?
      undefined :
      this.#room.peers.get(clientId);
    if (clientId === null || point === null || member === undefined) {
      this.#erase();

      return;
    }

    const { left, top, width, height } = this.#surface.getBoundingClientRect();
    const across = width <= 0 ? Infinity : point.x * height / width;
    if (Math.abs(across) > 1 || Math.abs(point.y) > 1) {
      this.#erase();

      return;
    }

    const color = peerProfileColor(clientId, member.profile);
    const cursor = this.#cursor ?? document.createElement("div");
    cursor.dataset.peerPointer = clientId;
    if (this.#cursor === null) {
      cursor.innerHTML = `${kArrow}<span></span>`;
      document.body.append(cursor);
      this.#cursor = cursor;
    }
    const x = left + (across + 1) / 2 * width;
    const y = top + (1 - point.y) / 2 * height;
    cursor.style.cssText = `${kCursorStyle}color:${color};transform:translate(${x}px,${y}px);`;
    const label = cursor.lastElementChild;
    if (label instanceof HTMLElement) {
      label.style.cssText = `${kLabelStyle}background:${color};`;
      label.textContent = toPresencePeer(member).displayName;
    }
  }
}
