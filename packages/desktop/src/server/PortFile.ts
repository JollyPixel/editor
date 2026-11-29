// Import Third-party Dependencies
import * as z from "zod";

// Import Internal Dependencies
import { JsonFile } from "../common/JsonFile.ts";

// CONSTANTS
const kAnyPort = 0;
const kPortSchema = z.object({
  port: z.int().min(1).max(65_535)
});

export type Listen = (port: number) => Promise<URL>;

export class PortFile {
  #file: JsonFile<z.infer<typeof kPortSchema>>;

  constructor(
    path: string
  ) {
    this.#file = new JsonFile(path, kPortSchema);
  }

  async listen(
    listen: Listen
  ): Promise<URL> {
    const url = await this.#listenRemembered(listen);
    await this.#file.write({
      port: Number(url.port)
    });

    return url;
  }

  async #listenRemembered(
    listen: Listen
  ): Promise<URL> {
    const port = await this.#remembered();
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

  async #remembered(): Promise<number> {
    try {
      return (await this.#file.read())?.port ?? kAnyPort;
    }
    catch {
      return kAnyPort;
    }
  }
}

function isAddressInUse(
  error: unknown
): boolean {
  return error instanceof Error &&
    "code" in error &&
    error.code === "EADDRINUSE";
}
