// Import Third-party Dependencies
import type { SearchQuery } from "@jolly-pixel/ui";

// CONSTANTS
const kProtocol = "jolly-docs:";

export interface DocsPage {
  readonly id: string;
  readonly title: string;
  load(): Promise<string>;
}

export interface DocsSection {
  readonly label: string;
  readonly pages: readonly DocsPage[];
}

export interface DocsBook {
  readonly label: string;
  readonly pages: readonly DocsPage[];
  readonly sections: readonly DocsSection[];
}

export interface DocsPlace {
  readonly book: DocsBook;
  readonly section?: DocsSection;
  readonly page: DocsPage;
}

export type DocsLink = DocsPage | "external" | "missing";

export class DocsLibrary {
  static readonly EMPTY = new DocsLibrary([]);

  readonly openings: readonly DocsPlace[];
  #places = new Map<string, DocsPlace>();

  constructor(
    books: readonly DocsBook[]
  ) {
    const openings: DocsPlace[] = [];
    for (const book of books) {
      const places = [...placesIn(book)];
      for (const place of places) {
        this.#places.set(place.page.id, place);
      }
      if (places.length > 0) {
        openings.push(places[0]);
      }
    }
    this.openings = openings;
  }

  get ids(): string[] {
    return [...this.#places.keys()];
  }

  get first(): DocsPlace | undefined {
    return this.openings.at(0);
  }

  find(
    id: string
  ): DocsPlace | undefined {
    return this.#places.get(id);
  }

  search(
    query: SearchQuery
  ): DocsPlace[] {
    return [...this.#places.values()]
      .filter((place) => query.matches(place.page.title));
  }

  link(
    from: DocsPage,
    href: string
  ): DocsLink {
    try {
      const url = new URL(href, `${kProtocol}/${from.id}`);
      if (url.protocol !== kProtocol) {
        return "external";
      }

      const place = this.find(decodeURIComponent(url.pathname.slice(1)));

      return place?.page ?? "missing";
    }
    catch {
      return "missing";
    }
  }
}

function* placesIn(
  book: DocsBook
): IterableIterator<DocsPlace> {
  for (const page of book.pages) {
    yield {
      book,
      page
    };
  }
  for (const section of book.sections) {
    for (const page of section.pages) {
      yield {
        book,
        section,
        page
      };
    }
  }
}
