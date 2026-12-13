// Import Third-party Dependencies
import { EDITOR_PAGES_PATH, type EditorDescriptor } from "@jolly-pixel/server";

// CONSTANTS
const kEagerFiles = [
  "script[type=\"module\"][src]",
  "link[rel=\"modulepreload\"][href]",
  "link[rel=\"stylesheet\"][href]"
].join(", ");

export class EditorPrefetch {
  readonly #pages: URL[];

  constructor(
    editors: Iterable<Pick<EditorDescriptor, "name">>,
    base: string | URL
  ) {
    this.#pages = Array.from(
      editors,
      ({ name }) => new URL(`${EDITOR_PAGES_PATH}${name}/`, base)
    );
  }

  async run(): Promise<void> {
    const pages = await Promise.allSettled(
      this.#pages.map((page) => this.#eagerFiles(page))
    );
    const files = new Set<string>();
    for (const page of pages) {
      if (page.status === "fulfilled") {
        for (const file of page.value) {
          files.add(file);
        }
      }
    }
    await Promise.allSettled(Array.from(files, async(file) => {
      const response = await fetch(file, { priority: "low" });
      await response.arrayBuffer();
    }));
  }

  async #eagerFiles(
    page: URL
  ): Promise<string[]> {
    const response = await fetch(page, { priority: "low" });
    if (!response.ok) {
      return [];
    }

    const html = new DOMParser().parseFromString(
      await response.text(),
      "text/html"
    );

    return Array.from(html.querySelectorAll(kEagerFiles)).flatMap((element) => {
      const file = element.getAttribute("src") ?? element.getAttribute("href");

      return file === null ? [] : [new URL(file, page).href];
    });
  }
}
