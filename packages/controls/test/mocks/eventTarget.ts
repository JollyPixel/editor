// Import Third-party Dependencies
import { Event } from "happy-dom";

export class EventTargetAdapter {
  protected listeners = new Map<
    string,
    Set<(event: Event) => void>
  >();

  addEventListener(
    type: string,
    listener: (event: Event) => void
  ) {
    let listeners = this.listeners.get(type);
    if (listeners === undefined) {
      listeners = new Set();
      this.listeners.set(type, listeners);
    }
    listeners.add(listener);
  }

  removeEventListener(
    type: string,
    listener: (event: Event) => void
  ) {
    this.listeners.get(type)?.delete(listener);
  }

  dispatch(
    type: string,
    event: unknown
  ) {
    for (const listener of this.listeners.get(type) ?? []) {
      listener(event as Event);
    }
  }
}
