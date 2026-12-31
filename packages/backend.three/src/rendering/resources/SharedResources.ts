export interface DisposableResource {
  dispose(): void;
}

export interface ResourceLease<TResource> {
  readonly value: TResource;
  release(): void;
}

interface SharedEntry<TResource> {
  readonly value: TResource;
  users: number;
}

export function ownedResource<TResource extends DisposableResource>(
  value: TResource
): ResourceLease<TResource> {
  let released = false;

  return {
    value,
    release: () => {
      if (!released) {
        released = true;
        value.dispose();
      }
    }
  };
}

export function borrowedResource<TResource>(
  value: TResource
): ResourceLease<TResource> {
  return {
    value,
    release: () => undefined
  };
}

export class SharedResources<
  TResource extends DisposableResource,
  TKey = string
> {
  #entries = new Map<TKey, SharedEntry<TResource>>();

  get size(): number {
    return this.#entries.size;
  }

  lease(
    key: TKey,
    create: () => TResource
  ): ResourceLease<TResource> {
    let entry = this.#entries.get(key);
    if (entry === undefined) {
      entry = {
        value: create(),
        users: 0
      };
      this.#entries.set(key, entry);
    }
    entry.users++;

    const leased = entry;
    let released = false;

    return {
      value: leased.value,
      release: () => {
        if (released) {
          return;
        }
        released = true;
        leased.users--;
        if (leased.users === 0 && this.#entries.get(key) === leased) {
          this.#entries.delete(key);
          leased.value.dispose();
        }
      }
    };
  }
}
