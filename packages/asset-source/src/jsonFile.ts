// Import Internal Dependencies
import type { AssetSource } from "./AssetSource.ts";
import { AssetPathNotFoundError } from "./errors/AssetPathNotFoundError.ts";

// CONSTANTS
const kDecoder = new TextDecoder();
const kEncoder = new TextEncoder();

export async function readJsonFile(
  source: AssetSource,
  path: string
): Promise<unknown> {
  try {
    const raw = await source.read(path);

    return JSON.parse(
      kDecoder.decode(raw)
    );
  }
  catch (error) {
    if (
      error instanceof AssetPathNotFoundError ||
      error instanceof SyntaxError
    ) {
      return null;
    }

    throw error;
  }
}

export function writeJsonFile(
  source: AssetSource,
  path: string,
  value: unknown
): Promise<void> {
  return source.write(
    path,
    kEncoder.encode(
      `${JSON.stringify(value, null, 2)}\n`
    )
  );
}
