// Import Node.js Dependencies
import fs from "node:fs";
import { Writable } from "node:stream";

export interface TestTransportOptions {
  file: string;
  failsOn?: string;
}

export default function testTransport(
  options: TestTransportOptions
): Writable {
  const { file, failsOn } = options;

  return new Writable({
    write(
      chunk: Buffer,
      _encoding,
      done
    ) {
      if (failsOn !== undefined && chunk.includes(failsOn)) {
        done(new Error("the destination is gone"));

        return;
      }
      fs.appendFile(file, chunk, done);
    }
  });
}
