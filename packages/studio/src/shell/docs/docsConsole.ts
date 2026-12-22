// Import Third-party Dependencies
import type {
  CommandConsole,
  RegistrationHandle
} from "@jolly-pixel/console";

// Import Internal Dependencies
import type { DocsLibrary } from "./DocsLibrary.ts";

// CONSTANTS
export const DOCS_NAMESPACE = "docs";

export interface DocsOpener {
  openDocs(
    page?: string
  ): void;
}

export function docsConsole(
  commands: CommandConsole,
  opener: DocsOpener,
  library: DocsLibrary
): RegistrationHandle {
  const namespace = commands.registerNamespace(DOCS_NAMESPACE, {
    description: "The studio's Docs tab"
  });

  namespace.registerCommand("open", {
    description: "Open the Docs tab, on a page when one is given",
    args: [
      {
        name: "page",
        type: "enum",
        enumValues: library.ids
      }
    ],
    execute: ({ page }) => {
      opener.openDocs(page);
    }
  });

  return namespace;
}
