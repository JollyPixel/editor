export interface CorkableStream {
  cork(): void;
  uncork(): void;
}

// CONSTANTS
const kNoBytes = new Uint8Array(0);

export class WriteBatch {
  #held = new Set<CorkableStream>();
  #pending: ReturnType<typeof setImmediate> | null = null;
  #text: string | null = null;
  #bytes: Uint8Array<ArrayBuffer> = kNoBytes;

  hold(
    stream: CorkableStream
  ): void {
    if (this.#held.has(stream)) {
      return;
    }

    stream.cork();
    this.#held.add(stream);
    this.#pending ??= setImmediate(this.flush);
  }

  encode(
    text: string
  ): Uint8Array<ArrayBuffer> {
    if (text !== this.#text) {
      this.#text = text;
      this.#bytes = Buffer.from(text);
      this.#pending ??= setImmediate(this.flush);
    }

    return this.#bytes;
  }

  flush = (): void => {
    if (this.#pending !== null) {
      clearImmediate(this.#pending);
      this.#pending = null;
    }
    for (const stream of this.#held) {
      stream.uncork();
    }
    this.#held.clear();
    this.#text = null;
    this.#bytes = kNoBytes;
  };
}
