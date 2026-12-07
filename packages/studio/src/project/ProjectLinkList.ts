// Import Third-party Dependencies
import {
  PROJECT_LINKS_MAX,
  projectLinkSchema,
  type LinksSection
} from "@jolly-pixel/server";

// CONSTANTS
const kScheme = /^[a-z][a-z\d+.-]*:(?!\d)/i;

export class ProjectLinkList {
  static from(
    section: LinksSection
  ): ProjectLinkList {
    return new ProjectLinkList([...section]);
  }

  readonly urls: readonly string[];

  private constructor(
    urls: readonly string[]
  ) {
    this.urls = urls;
  }

  get full(): boolean {
    return this.urls.length >= PROJECT_LINKS_MAX;
  }

  with(
    text: string
  ): ProjectLinkList {
    if (this.full) {
      throw new RangeError(`a project lists at most ${PROJECT_LINKS_MAX} links`);
    }
    const address = text.trim();
    const parsed = projectLinkSchema.safeParse(
      kScheme.test(address) ? address : `https://${address}`
    );
    if (!parsed.success) {
      throw new RangeError("enter a web address, such as https://example.com");
    }
    if (this.urls.includes(parsed.data)) {
      throw new RangeError("this link is already listed");
    }

    return new ProjectLinkList([...this.urls, parsed.data]);
  }

  without(
    url: string
  ): ProjectLinkList {
    return new ProjectLinkList(this.urls.filter((listed) => listed !== url));
  }

  toJSON(): LinksSection {
    return [...this.urls];
  }
}
