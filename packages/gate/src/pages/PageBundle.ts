// Import Node.js Dependencies
import {
  readFile,
  readdir
} from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Import Internal Dependencies
import {
  PAGE_CONTENT_ELEMENT_ID,
  pageRefresh,
  pageTitle,
  type PageContent
} from "./PageContent.ts";

// CONSTANTS
const kTitle = /<title>[^<]*<\/title>/u;
const kEscapes: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  "\"": "&quot;",
  "'": "&#39;"
};
const kContentTypes: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2"
};
const kDefaultContentType = "application/octet-stream";

export interface BundledAsset {
  readonly bytes: Buffer;
  readonly contentType: string;
}

export class PageBundle {
  static readonly BUILD_DIRECTORY = new URL("../../dist/", import.meta.url);

  static async read(
    directory = PageBundle.BUILD_DIRECTORY
  ): Promise<PageBundle> {
    const folder = fileURLToPath(directory);
    let html: string;
    try {
      html = await readFile(path.join(folder, "index.html"), "utf8");
    }
    catch (cause) {
      throw new Error(
        `No page build in ${folder}: run "pnpm --filter @jolly-pixel/gate run build" first`,
        { cause }
      );
    }
    const assetsFolder = path.join(folder, "assets");
    const names = await readdir(assetsFolder).catch(() => []);
    const assets = await Promise.all(names.map(async(name): Promise<[string, BundledAsset]> => [
      name,
      {
        bytes: await readFile(path.join(assetsFolder, name)),
        contentType: kContentTypes[path.extname(name)] ?? kDefaultContentType
      }
    ]));

    return new PageBundle(html, assets);
  }

  #beforeTitle: string;
  #afterTitle: string;
  #assets: Map<string, BundledAsset>;

  constructor(
    html: string,
    assets: Iterable<[string, BundledAsset]> = []
  ) {
    const title = kTitle.exec(html);
    if (title === null) {
      throw new Error("The page build has no <title> element to replace");
    }
    this.#beforeTitle = html.slice(0, title.index);
    this.#afterTitle = html.slice(title.index + title[0].length);
    this.#assets = new Map(assets);
  }

  document(
    content: PageContent
  ): string {
    const { view } = content;
    const refreshUrl = pageRefresh(view);
    const refresh = refreshUrl === null ?
      "" :
      `<meta http-equiv="refresh" content="0;url=${escapeHtml(refreshUrl)}">`;
    const data = JSON.stringify(content).replaceAll("<", "\\u003c");

    return this.#beforeTitle +
      `<title>${escapeHtml(pageTitle(view))} - JollyPixel</title>${refresh}` +
      `<script type="application/json" id="${PAGE_CONTENT_ELEMENT_ID}">${data}</script>` +
      this.#afterTitle;
  }

  asset(
    name: string
  ): BundledAsset | undefined {
    return this.#assets.get(name);
  }
}

function escapeHtml(
  text: string
): string {
  return text.replace(/[&<>"']/gu, (character) => kEscapes[character]);
}
