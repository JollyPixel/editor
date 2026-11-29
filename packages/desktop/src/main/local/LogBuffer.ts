// Import Node.js Dependencies
import { EventEmitter } from "node:events";

// Import Internal Dependencies
import {
  LOG_LINES_KEPT,
  type LogLine,
  type LogStream
} from "../../ipc/pages.ts";

// CONSTANTS
const kLineBreak = /\r?\n/;

interface LogBufferEvents {
  line: [LogLine];
}

export class LogBuffer extends EventEmitter<LogBufferEvents> {
  #capacity: number;
  #lines: LogLine[] = [];
  #partial = new Map<LogStream, string>();

  constructor(
    capacity = LOG_LINES_KEPT
  ) {
    super();
    this.#capacity = capacity;
  }

  lines(): LogLine[] {
    return [...this.#lines];
  }

  write(
    stream: LogStream,
    chunk: string
  ): void {
    const parts = `${this.#partial.get(stream) ?? ""}${chunk}`.split(kLineBreak);
    this.#partial.set(stream, parts.pop() ?? "");
    for (const text of parts) {
      this.#push({
        stream,
        text
      });
    }
  }

  note(
    text: string
  ): void {
    this.#flush();
    this.#push({
      stream: "app",
      text
    });
  }

  #flush(): void {
    for (const [stream, text] of this.#partial) {
      if (text !== "") {
        this.#push({
          stream,
          text
        });
      }
    }
    this.#partial.clear();
  }

  #push(
    line: LogLine
  ): void {
    this.#lines.push(line);
    if (this.#lines.length > this.#capacity) {
      this.#lines.shift();
    }
    this.emit("line", line);
  }
}
