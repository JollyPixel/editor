// Import Third-party Dependencies
import type { ScriptDocument } from "@jolly-pixel/asset.script/client";

export interface SourceCompilationOptions<T> {
  document: Pick<ScriptDocument, "text" | "subscribe">;
  name: () => string;
  load: (source: string, name: string) => Promise<T>;
  compiled: (
    value: T,
    signal: AbortSignal
  ) => Promise<void> | void;
  failed: (error: unknown) => void;
}

// CONSTANTS
const kCompileDelayMs = 300;

export class SourceCompilation<T> {
  #options: SourceCompilationOptions<T>;
  #unsubscribe: () => void;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #run: AbortController | null = null;

  constructor(
    options: SourceCompilationOptions<T>
  ) {
    this.#options = options;
    this.#unsubscribe = options.document.subscribe("change", () => {
      clearTimeout(this.#timer);
      this.#timer = setTimeout(
        () => void this.#compile(),
        kCompileDelayMs
      );
    });
    void this.#compile();
  }

  dispose(): void {
    clearTimeout(this.#timer);
    this.#unsubscribe();
    this.#run?.abort();
  }

  async #compile(): Promise<void> {
    this.#run?.abort();
    const run = new AbortController();
    this.#run = run;

    const { document, name, load, compiled, failed } = this.#options;
    try {
      const value = await load(document.text, name());
      if (!run.signal.aborted) {
        await compiled(value, run.signal);
      }
    }
    catch (error) {
      if (!run.signal.aborted) {
        failed(error);
      }
    }
  }
}
