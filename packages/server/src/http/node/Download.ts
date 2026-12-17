// Import Node.js Dependencies
import type { Readable } from "node:stream";

export interface Download {
  fileName: string;
  body: Uint8Array | Readable;
}
