// Import Node.js Dependencies
import fs from "node:fs/promises";

// Import Third-party Dependencies
import { TaskChain } from "@jolly-pixel/utils";
import { writeFileAtomic } from "@openally/atomic-fs";
import type * as z from "zod";

// Import Internal Dependencies
import { JsonFileError } from "./errors/JsonFileError.ts";

export class JsonFile<TDocument> {
  #path: string;
  #schema: z.ZodType<TDocument>;
  #writes = new TaskChain();

  constructor(
    path: string,
    schema: z.ZodType<TDocument>
  ) {
    this.#path = path;
    this.#schema = schema;
  }

  async read(): Promise<TDocument | null> {
    let text: string;
    try {
      text = await fs.readFile(this.#path, "utf8");
    }
    catch (error) {
      if (isMissing(error)) {
        return null;
      }

      throw error;
    }

    try {
      return this.#schema.parse(JSON.parse(text));
    }
    catch (error) {
      throw new JsonFileError(
        `"${this.#path}" does not hold what the app expects.`,
        error
      );
    }
  }

  async write(
    document: TDocument
  ): Promise<void> {
    const text = `${JSON.stringify(document, null, 2)}\n`;
    await this.#writes.run(() => writeFileAtomic(this.#path, text, {
      mkdir: true
    }));
  }
}

function isMissing(
  error: unknown
): boolean {
  return error instanceof Error &&
    "code" in error &&
    error.code === "ENOENT";
}
