// Import Internal Dependencies
import type { ScriptOutline } from "../ScriptOutline.schema.ts";

export async function readScriptOutline(
  text: string
): Promise<ScriptOutline | null> {
  const { OutlineReader } = await import("../reader/OutlineReader.ts");

  return OutlineReader.read(text);
}
