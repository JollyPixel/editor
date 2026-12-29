// Import Third-party Dependencies
import type { ScriptDocument } from "@jolly-pixel/asset.script/client";
import type { AssetLease } from "@jolly-pixel/asset-server/client";

// Import Internal Dependencies
import {
  SourceCompilation,
  type SourceCompilationOptions
} from "./SourceCompilation.ts";

export interface LeasedCompilationOptions<T> extends Pick<
  SourceCompilationOptions<T>,
  "name" | "load" | "failed"
> {
  lease: Pick<AssetLease<ScriptDocument>, "document" | "ready">;
  changed: () => void;
}

export class LeasedCompilation<T> {
  #value: T | null = null;
  #compilation: Promise<SourceCompilation<T> | null>;
  #disposed = false;

  constructor(
    options: LeasedCompilationOptions<T>
  ) {
    const { lease, name, load, failed, changed } = options;
    this.#compilation = lease.ready.then(
      () => (this.#disposed ? null : new SourceCompilation({
        document: lease.document,
        name,
        load,
        compiled: (value) => {
          this.#value = value;
          changed();
        },
        failed
      })),
      () => null
    );
  }

  get value(): T | null {
    return this.#value;
  }

  dispose(): void {
    this.#disposed = true;
    void this.#compilation.then(
      (compilation) => compilation?.dispose()
    );
  }
}
