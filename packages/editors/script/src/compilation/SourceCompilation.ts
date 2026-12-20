// Import Third-party Dependencies
import type { ScriptDocument } from "@jolly-pixel/asset.script/client";

// Import Internal Dependencies
import { SettledEdits } from "../text/SettledEdits.ts";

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
  #edits: SettledEdits;
  #run: AbortController | null = null;

  constructor(
    options: SourceCompilationOptions<T>
  ) {
    this.#options = options;
    this.#edits = new SettledEdits(
      options.document,
      kCompileDelayMs,
      () => void this.#compile()
    );
    void this.#compile();
  }

  dispose(): void {
    this.#edits.dispose();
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
