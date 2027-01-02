// Import Third-party Dependencies
import type {
  ScriptDiagnostic,
  ScriptDiagnosticSeverity
} from "@jolly-pixel/scripting";

// Import Internal Dependencies
import type { TextLines } from "../text/TextLines.ts";

export class CodeProblems {
  #sorted: readonly ScriptDiagnostic[];

  constructor(
    sorted: readonly ScriptDiagnostic[]
  ) {
    this.#sorted = sorted;
  }

  at(
    offset: number
  ): ScriptDiagnostic[] {
    return this.#sorted.filter((diagnostic) => (
      diagnostic.start <= offset &&
      offset <= diagnostic.start + Math.max(diagnostic.length, 1)
    ));
  }

  within(
    from: number,
    to: number
  ): ScriptDiagnostic[] {
    return this.#sorted.filter((diagnostic) => (
      diagnostic.start <= to &&
      diagnostic.start + diagnostic.length >= from
    ));
  }

  startingOn(
    lines: TextLines,
    line: number
  ): ScriptDiagnostic | null {
    const from = lines.lineStart(line);
    const found = this.within(from, lines.lineEnd(line))
      .filter(({ start }) => start >= from);

    return found.find(({ severity }) => severity === "error") ?? found[0] ?? null;
  }

  lineSeverity(
    lines: TextLines,
    line: number
  ): ScriptDiagnosticSeverity | null {
    const from = lines.lineStart(line);
    let severity: ScriptDiagnosticSeverity | null = null;
    for (const diagnostic of this.within(from, lines.lineEnd(line))) {
      if (diagnostic.severity === "error") {
        return "error";
      }
      severity = diagnostic.severity;
    }

    return severity;
  }
}
