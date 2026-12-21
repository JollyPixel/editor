export class AwaitedArrival {
  #id: string | null = null;
  #until = 0;
  #patienceMs: number;
  #now: () => number;

  constructor(
    patienceMs: number,
    now: () => number = () => performance.now()
  ) {
    this.#patienceMs = patienceMs;
    this.#now = now;
  }

  await(
    id: string
  ): void {
    this.#id = id;
    this.#until = this.#now() + this.#patienceMs;
  }

  forget(): void {
    this.#id = null;
  }

  arrival<TArrived>(
    find: (id: string) => TArrived | undefined
  ): TArrived | null {
    const id = this.#id;
    if (id === null) {
      return null;
    }
    if (this.#now() > this.#until) {
      this.#id = null;

      return null;
    }

    const arrived = find(id);
    if (arrived === undefined) {
      return null;
    }
    this.#id = null;

    return arrived;
  }
}
