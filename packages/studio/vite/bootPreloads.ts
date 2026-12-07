// Import Third-party Dependencies
import type {
  HtmlTagDescriptor,
  Plugin,
  Rolldown
} from "vite";
import {
  ACCOUNTS_ROUTES,
  ACCOUNTS_URL_PATH
} from "@jolly-pixel/accounts";
import { PROJECT_MANIFEST_FILE } from "@jolly-pixel/server";

// CONSTANTS
const kShellPage = "/index.html";
const kStaticMode = "static";
const kOfflineParam = "offline";

export interface BootPreloadsOptions {
  /**
   * Absolute path of the module the shell imports to run without a server.
   */
  offlineModule?: string;
}

export function bootPreloads(
  options: BootPreloadsOptions = {}
): Plugin {
  const { offlineModule } = options;
  let backend = true;

  return {
    name: "studio-boot-preloads",
    configResolved(config) {
      backend = config.mode !== kStaticMode;
    },
    transformIndexHtml: {
      order: "post",
      handler(_html, context) {
        if (context.path !== kShellPage) {
          return [];
        }

        const files = [`./${PROJECT_MANIFEST_FILE}`];
        if (backend) {
          files.push(`.${ACCOUNTS_URL_PATH}${ACCOUNTS_ROUTES.me.path}`);
        }
        const tags = files.map(preload);
        const { bundle, chunk } = context;
        if (
          offlineModule === undefined ||
          bundle === undefined ||
          chunk === undefined
        ) {
          return tags;
        }

        const offline = offlineChunks(bundle, chunk, offlineModule);
        if (offline.length === 0) {
          return tags;
        }

        return [
          ...tags,
          ...(backend ? [preloadWhenOffline(offline)] : offline.map(modulePreload))
        ];
      }
    }
  };
}

function offlineChunks(
  bundle: Rolldown.OutputBundle,
  shell: Rolldown.OutputChunk,
  offlineModule: string
): string[] {
  const chunks = new Map<string, Rolldown.OutputChunk>();
  for (const output of Object.values(bundle)) {
    if (output.type === "chunk") {
      chunks.set(output.fileName, output);
    }
  }
  const offline = Array.from(chunks.values()).find(
    (chunk) => normalize(chunk.facadeModuleId) === normalize(offlineModule)
  );
  if (offline === undefined) {
    return [];
  }

  const eager = staticClosure(chunks, [shell.fileName]);

  return Array.from(staticClosure(chunks, [offline.fileName]))
    .filter((fileName) => !eager.has(fileName))
    .map((fileName) => `./${fileName}`);
}

function staticClosure(
  chunks: ReadonlyMap<string, Rolldown.OutputChunk>,
  roots: Iterable<string>
): Set<string> {
  const seen = new Set<string>();
  const pending = Array.from(roots);
  for (let fileName = pending.pop(); fileName !== undefined; fileName = pending.pop()) {
    if (seen.has(fileName)) {
      continue;
    }
    seen.add(fileName);
    pending.push(...chunks.get(fileName)?.imports ?? []);
  }

  return seen;
}

function normalize(
  id: string | null
): string {
  return (id ?? "").replaceAll("\\", "/");
}

function preload(
  href: string
): HtmlTagDescriptor {
  return {
    tag: "link",
    attrs: {
      rel: "preload",
      href,
      as: "fetch",
      crossorigin: "anonymous"
    },
    injectTo: "head-prepend"
  };
}

function modulePreload(
  href: string
): HtmlTagDescriptor {
  return {
    tag: "link",
    attrs: {
      rel: "modulepreload",
      href,
      crossorigin: ""
    },
    injectTo: "head"
  };
}

function preloadWhenOffline(
  hrefs: string[]
): HtmlTagDescriptor {
  return {
    tag: "script",
    children: `if (new URLSearchParams(location.search).has(${JSON.stringify(kOfflineParam)})) {` +
      `for (const href of ${JSON.stringify(hrefs)}) {` +
      "const link = document.createElement(\"link\");" +
      "link.rel = \"modulepreload\";" +
      "link.crossOrigin = \"\";" +
      "link.href = href;" +
      "document.head.append(link);" +
      "}" +
      "}",
    injectTo: "head"
  };
}
