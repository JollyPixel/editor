// Import Internal Dependencies
import type { Repository } from "../workspace/Repository.ts";

// CONSTANTS
const kScope = "@jolly-pixel/";

export class WorkspaceDescriptions {
  readonly #repository: Repository;

  constructor(
    repository: Repository
  ) {
    this.#repository = repository;
  }

  * problems(): IterableIterator<string> {
    const rootReadme = this.#repository.read("README.md") ?? "";

    for (const { relativePath, manifest } of this.#repository.workspaces) {
      if (!manifest.description) {
        yield `${manifest.name}: package.json has no description`;
        continue;
      }
      const description = plain(manifest.description);

      const link = `- [${manifest.name.replace(kScope, "")}](./${relativePath}) - `;
      const line = rootReadme.split("\n").find((candidate) => candidate.startsWith(link));
      if (line === undefined) {
        yield `README.md: no "${link}..." line for ${manifest.name}`;
      }
      else if (plain(line.slice(link.length)) !== description) {
        yield `README.md: the ${manifest.name} line differs from its package.json description`;
      }

      const readme = this.#repository.read(`${relativePath}/README.md`);
      const firstParagraph = readme
        ?.split(/\n{2,}/)
        .map((block) => block.trim())
        .find((block) => block !== "" && !block.startsWith("<") && !/^# [^\n]*$/.test(block));
      if (readme !== null && plain(firstParagraph ?? "") !== description) {
        yield `${relativePath}/README.md: the first paragraph differs from the package.json description`;
      }
    }
  }
}

function plain(
  text: string
): string {
  return text.replaceAll("`", "").trim();
}
