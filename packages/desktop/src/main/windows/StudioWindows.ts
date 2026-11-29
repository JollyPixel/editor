// Import Third-party Dependencies
import { PROJECT_PAGES_PREFIX } from "@jolly-pixel/server";

// CONSTANTS
const kProjectPage = new RegExp(`^.*?${PROJECT_PAGES_PREFIX}[^/]+/`);

export interface StudioWindow {
  readonly url: URL;
  readonly partition: string;
  readonly loaded: Promise<void>;
  focus(): void;
  onClosed(listener: () => void): void;
}

export type StudioWindowFactory = (
  url: URL,
  partition: string
) => StudioWindow;

export class StudioWindows {
  #create: StudioWindowFactory;
  #opened = new Set<StudioWindow>();

  constructor(
    create: StudioWindowFactory
  ) {
    this.#create = create;
  }

  async open(
    url: URL,
    partition: string
  ): Promise<void> {
    const page = studioPage(url);
    for (const opened of this.#opened) {
      if (opened.partition === partition && studioPage(opened.url) === page) {
        opened.focus();

        return;
      }
    }

    const window = this.#create(url, partition);
    this.#opened.add(window);
    window.onClosed(() => this.#opened.delete(window));
    await window.loaded;
  }
}

function studioPage(
  url: URL
): string {
  const project = kProjectPage.exec(url.pathname);

  return `${url.origin}${project === null ? "/" : project[0]}`;
}

export function projectPage(
  server: URL,
  slug: string
): URL {
  return new URL(
    `.${PROJECT_PAGES_PREFIX}${encodeURIComponent(slug)}/`,
    server
  );
}
