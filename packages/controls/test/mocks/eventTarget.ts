type Listener = (event: any) => void;

export class EventTargetAdapter {
  #listeners = new Map<string, Set<Listener>>();

  addEventListener(
    type: string,
    listener: Listener
  ) {
    this.#listeners.set(type, (this.#listeners.get(type) ?? new Set()).add(listener));
  }

  removeEventListener(
    type: string,
    listener: Listener
  ) {
    this.#listeners.get(type)?.delete(listener);
  }

  dispatch(
    type: string,
    event: unknown
  ) {
    this.#listeners.get(type)?.forEach((listener) => listener(event));
  }
}
