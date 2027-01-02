// Import Third-party Dependencies
import type { ScriptChange } from "@jolly-pixel/asset.script/client";
import type { ScriptDiagnostic } from "@jolly-pixel/scripting";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import { CodeProblems } from "./CodeProblems.ts";

export type DiagnosticSource = "lint" | "types";

export type ShownProblems = "all" | "errors" | "none";

export type CodeDiagnosticsEvents = {
  change: () => void;
};

export class CodeDiagnostics extends Emitter<CodeDiagnosticsEvents> {
  #sources = new Map<DiagnosticSource, readonly ScriptDiagnostic[]>();
  #all: readonly ScriptDiagnostic[] = [];

  get all(): readonly ScriptDiagnostic[] {
    return this.#all;
  }

  showing(
    shown: ShownProblems
  ): CodeProblems {
    switch (shown) {
      case "all":
        return new CodeProblems(this.#all);
      case "errors":
        return new CodeProblems(this.#all.filter(({ severity }) => severity === "error"));
      case "none":
        return new CodeProblems([]);
    }
  }

  replace(
    source: DiagnosticSource,
    diagnostics: Iterable<ScriptDiagnostic>
  ): void {
    this.#sources.set(source, Array.from(diagnostics));
    this.#merge();
  }

  follow(
    { edit, origin }: ScriptChange
  ): void {
    if (origin === "load") {
      this.#sources.clear();
    }

    for (const [source, diagnostics] of this.#sources) {
      this.#sources.set(source, diagnostics.map((diagnostic) => {
        const start = edit.mapPosition(diagnostic.start, "after");
        const end = edit.mapPosition(diagnostic.start + diagnostic.length, "before");

        return {
          ...diagnostic,
          start,
          length: Math.max(end - start, 0)
        };
      }));
    }
    this.#merge();
  }

  #merge(): void {
    this.#all = Array.from(this.#sources.values())
      .flat()
      .sort((left, right) => left.start - right.start);
    this.emit("change");
  }
}
