// Import Node.js Dependencies
import fs from "node:fs/promises";
import path from "node:path";

// Import Third-party Dependencies
import * as z from "zod";

// CONSTANTS
const kAnyPort = 0;
const kPortSchema = z.object({
  port: z.int().min(1).max(65_535)
});

export type Listen = (port: number) => Promise<URL>;

export class PortFile {
  #file: string;

  constructor(
    file: string
  ) {
    this.#file = file;
  }

  async listen(
    listen: Listen
  ): Promise<URL> {
    const url = await this.#listenRemembered(listen);
    await fs.mkdir(path.dirname(this.#file), { recursive: true });
    await fs.writeFile(
      this.#file,
      `${JSON.stringify({ port: Number(url.port) })}\n`
    );

    return url;
  }

  async #listenRemembered(
    listen: Listen
  ): Promise<URL> {
    const port = await this.#read();
    try {
      return await listen(port);
    }
    catch (error) {
      if (port === kAnyPort || !isAddressInUse(error)) {
        throw error;
      }

      return listen(kAnyPort);
    }
  }

  async #read(): Promise<number> {
    let text: string;
    try {
      text = await fs.readFile(this.#file, "utf8");
    }
    catch {
      return kAnyPort;
    }
    const result = kPortSchema.safeParse(parseJson(text));

    return result.success ? result.data.port : kAnyPort;
  }
}

function parseJson(
  text: string
): unknown {
  try {
    return JSON.parse(text);
  }
  catch {
    return undefined;
  }
}

function isAddressInUse(
  error: unknown
): boolean {
  return error instanceof Error &&
    "code" in error &&
    error.code === "EADDRINUSE";
}
