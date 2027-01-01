// Import Third-party Dependencies
import type {
  ClientSocket,
  ClientSocketEvent,
  ClientSocketEventType
} from "@jolly-pixel/network/client";

export class IdleSocket implements ClientSocket {
  #listeners: Array<[ClientSocketEventType, (event: ClientSocketEvent) => void]> = [];

  send(): void {
    return undefined;
  }

  close(): void {
    this.emit("close", { code: 1000 });
  }

  addEventListener(
    type: ClientSocketEventType,
    listener: (event: ClientSocketEvent) => void
  ): void {
    this.#listeners.push([type, listener]);
  }

  emit(
    type: ClientSocketEventType,
    event: ClientSocketEvent
  ): void {
    for (const [listened, listener] of this.#listeners) {
      if (listened === type) {
        listener(event);
      }
    }
  }
}
