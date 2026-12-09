export interface BatteryStatus extends EventTarget {
  readonly charging: boolean;
}

export type BatteryRequest = () => Promise<BatteryStatus>;

export class BatteryPower {
  #request: BatteryRequest | null;
  #battery: BatteryStatus | null = null;
  #requested = false;
  #listeners = new Set<() => void>();
  #disposed = false;

  constructor(
    request: BatteryRequest | null = webBatteryRequest()
  ) {
    this.#request = request;
  }

  get discharging(): boolean {
    return this.#battery?.charging === false;
  }

  watch(
    listener: () => void
  ): () => void {
    this.#listeners.add(listener);
    if (!this.#requested) {
      this.#requested = true;
      void this.#connect();
    }

    return () => {
      this.#listeners.delete(listener);
    };
  }

  dispose(): void {
    this.#battery?.removeEventListener("chargingchange", this.#notify);
    this.#battery = null;
    this.#listeners.clear();
    this.#disposed = true;
  }

  async #connect(): Promise<void> {
    const battery = await this.#request?.().catch(() => null);
    if (battery === undefined || battery === null || this.#disposed) {
      return;
    }

    this.#battery = battery;
    battery.addEventListener("chargingchange", this.#notify);
    this.#notify();
  }

  readonly #notify = (): void => {
    for (const listener of this.#listeners) {
      listener();
    }
  };
}

function webBatteryRequest(): BatteryRequest | null {
  const navigator: object | undefined = globalThis.navigator;
  const getBattery: unknown = navigator === undefined ?
    undefined :
    Reflect.get(navigator, "getBattery");
  if (typeof getBattery !== "function") {
    return null;
  }

  return () => Promise.resolve(Reflect.apply(getBattery, navigator, []));
}
