// Import Third-party Dependencies
import { insertInHead } from "@jolly-pixel/asset-server";
import * as z from "zod";

// Import Internal Dependencies
import type { ModuleImports } from "../manifest/ModuleImports.ts";

// CONSTANTS
const kImportMapStart = "<script type=\"importmap\">";
const kScriptEnd = "</script>";
const kImportMapSchema = z.object({
  imports: z.record(z.string(), z.string()).default({})
});

export class PlayerPage {
  static parse(
    html: string
  ): PlayerPage {
    const start = html.indexOf(kImportMapStart);
    const contentStart = start + kImportMapStart.length;
    const end = start === -1 ? -1 : html.indexOf(kScriptEnd, contentStart);
    if (end === -1) {
      return new PlayerPage(html, {});
    }

    const { imports } = kImportMapSchema.parse(
      JSON.parse(html.slice(contentStart, end))
    );
    const rest = html.slice(end + kScriptEnd.length).trimStart();

    return new PlayerPage(html.slice(0, start) + rest, imports);
  }

  readonly imports: ModuleImports;

  #html: string;

  constructor(
    html: string,
    imports: ModuleImports
  ) {
    this.#html = html;
    this.imports = { ...imports };
  }

  withImports(
    imports: ModuleImports
  ): PlayerPage {
    return new PlayerPage(this.#html, {
      ...this.imports,
      ...imports
    });
  }

  filterImports(
    keeps: (specifier: string) => boolean
  ): PlayerPage {
    return new PlayerPage(this.#html, Object.fromEntries(
      Object.entries(this.imports).filter(
        ([specifier]) => keeps(specifier)
      )
    ));
  }

  toString(): string {
    if (Object.keys(this.imports).length === 0) {
      return this.#html;
    }

    const map = JSON.stringify({ imports: this.imports })
      .replaceAll("<", "\\u003c");

    return insertInHead(
      this.#html,
      `<script type="importmap">${map}</script>`
    );
  }
}
