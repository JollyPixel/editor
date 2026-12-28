// Import Internal Dependencies
import { listenUntil } from "./listenUntil.ts";

export type PeerFollowListener = (personId: string | null) => void;
export type PeerJoinListener = (personId: string) => void;

export interface PeerFollowShell {
  reportMirrored(mirrored: boolean): void;
  startInEye(personId: string): void;
}

export class PeerFollow {
  static readonly page = new PeerFollow();

  #personId: string | null = null;
  #mirrors = 0;
  #shell: PeerFollowShell | null = null;
  #listeners = new Set<PeerFollowListener>();
  #joinListeners = new Set<PeerJoinListener>();
  #unreadJoin: string | null = null;

  get personId(): string | null {
    return this.#personId;
  }

  set personId(
    value: string | null
  ) {
    if (value === this.#personId) {
      return;
    }

    this.#personId = value;
    for (const listener of [...this.#listeners]) {
      listener(value);
    }
  }

  get mirrors(): boolean {
    return this.#mirrors > 0;
  }

  mirror(): () => void {
    let held = true;
    this.#countMirrors(1);

    return () => {
      if (held) {
        held = false;
        this.#countMirrors(-1);
      }
    };
  }

  get offersInEye(): boolean {
    return this.#shell !== null;
  }

  connect(
    shell: PeerFollowShell
  ): void {
    this.#shell = shell;
    if (this.mirrors) {
      shell.reportMirrored(true);
    }
  }

  startInEye(
    personId: string
  ): void {
    this.#shell?.startInEye(personId);
  }

  watch(
    listener: PeerFollowListener,
    signal: AbortSignal
  ): void {
    if (listenUntil(this.#listeners, listener, signal)) {
      listener(this.#personId);
    }
  }

  join(
    personId: string
  ): void {
    if (this.#joinListeners.size === 0) {
      this.#unreadJoin = personId;

      return;
    }

    for (const listener of [...this.#joinListeners]) {
      listener(personId);
    }
  }

  #countMirrors(
    delta: number
  ): void {
    const before = this.mirrors;
    this.#mirrors += delta;
    if (this.mirrors !== before) {
      this.#shell?.reportMirrored(this.mirrors);
    }
  }

  onJoin(
    listener: PeerJoinListener,
    signal: AbortSignal
  ): void {
    if (!listenUntil(this.#joinListeners, listener, signal)) {
      return;
    }

    const unread = this.#unreadJoin;
    this.#unreadJoin = null;
    if (unread !== null) {
      listener(unread);
    }
  }
}
