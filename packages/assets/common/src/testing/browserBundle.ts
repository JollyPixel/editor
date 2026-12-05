// Import Third-party Dependencies
import { build } from "rolldown";

// CONSTANTS
export const KIND_HANDLER_INPUT =
  /[/\\]asset-server[/\\]dist[/\\]model[/\\]kinds[/\\](?:authoring|errors)[/\\]|AssetKind\.ts$/;

export async function browserBundleInputs(
  entryPoint: string,
  ...patterns: RegExp[]
): Promise<string[]> {
  const { output } = await build({
    input: entryPoint,
    platform: "browser",
    write: false,
    onLog(
      _level,
      log,
      handler
    ) {
      if (log.code === "UNRESOLVED_IMPORT") {
        handler("error", log);
      }
    }
  });

  return output
    .flatMap((file) => (file.type === "chunk" ? Object.entries(file.modules) : []))
    .filter(([moduleId, { renderedLength }]) => (
      renderedLength > 0 && patterns.some((pattern) => pattern.test(moduleId))
    ))
    .map(([moduleId]) => moduleId);
}
