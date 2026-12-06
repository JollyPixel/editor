// CONSTANTS
const kFrameLine = /^\s*(?:at\s+)?(?:(.*?)\s*\(|(.*?)@)?(\S+):(\d+):(\d+)\)?\s*$/;
const kAsyncPrefix = /^async\s+/;

export interface StackFrame {
  readonly call: string;
  readonly url: string;
  readonly line: number;
  readonly column: number;
}

export function parseStack(
  stack: string
): StackFrame[] {
  const frames: StackFrame[] = [];
  for (const line of stack.split("\n")) {
    const match = kFrameLine.exec(line);
    if (match !== null && URL.canParse(match[3])) {
      frames.push({
        call: (match[1] ?? match[2] ?? "").replace(kAsyncPrefix, ""),
        url: match[3],
        line: Number(match[4]),
        column: Number(match[5])
      });
    }
  }

  return frames;
}
