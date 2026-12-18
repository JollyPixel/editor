// Import Node.js Dependencies
import fs from "node:fs/promises";
import path from "node:path";

// Import Internal Dependencies
import type { EditorPackage } from "../../editors/node/EditorPackage.ts";
import {
  PROJECT_MANIFEST_FILE,
  ProjectManifest,
  type KindPackageDescriptor,
  type ManifestKind
} from "../ProjectManifest.ts";
import type {
  Project,
  ProjectPackages
} from "./Project.ts";

export interface ShellPackagesData {
  editors: Iterable<Pick<EditorPackage, "package" | "kinds">>;
  kinds: Iterable<Pick<ManifestKind, "kind" | "label" | "companions">>;
  kindPackages: Iterable<Pick<KindPackageDescriptor, "name" | "kinds">>;
}

export interface MissingPackage {
  name: string;
  kinds: string[];
  adds: ProjectPackages;
}

export class ShellPackages {
  static compiledFrom(
    project: Pick<Project, "editors" | "kinds">
  ): ShellPackages {
    return new ShellPackages({
      editors: project.editors,
      kinds: project.kinds.descriptors(),
      kindPackages: project.kinds.packages.map((kindPackage) => {
        return {
          name: kindPackage.name,
          kinds: kindPackage.descriptors.map(({ kind }) => kind)
        };
      })
    });
  }

  static async read(
    shell: string
  ): Promise<ShellPackages> {
    const file = path.join(shell, PROJECT_MANIFEST_FILE);
    let text: string;
    try {
      text = await fs.readFile(file, "utf8");
    }
    catch (error) {
      throw new Error(
        `"${file}" is missing: build the studio before serving it.`,
        { cause: error }
      );
    }

    return new ShellPackages(ProjectManifest.parse(JSON.parse(text)));
  }

  #editors: ReadonlyMap<string, readonly string[]>;
  #kindPackages: ReadonlyMap<string, readonly string[]>;
  #kinds: ReadonlyMap<string, Pick<ManifestKind, "label" | "companions">>;

  constructor(
    data: ShellPackagesData
  ) {
    this.#editors = new Map(Array.from(
      data.editors,
      (editor) => [editor.package, [...editor.kinds]]
    ));
    this.#kindPackages = new Map(Array.from(
      data.kindPackages,
      (kindPackage) => [kindPackage.name, [...kindPackage.kinds]]
    ));
    this.#kinds = new Map(Array.from(
      data.kinds,
      ({ kind, label, companions }) => [kind, { label, companions }]
    ));
  }

  missingFrom(
    project: ProjectPackages
  ): MissingPackage[] {
    const kindPackages = [...this.#kindPackages].filter(
      ([name]) => !project.kinds.includes(name)
    );
    const editors = [...this.#editors]
      .filter(([name]) => !project.editors.includes(name))
      .map(([name, kinds]) => {
        const needed = new Set(kinds.flatMap(
          (kind) => [kind, ...this.#kinds.get(kind)?.companions ?? []]
        ));

        return this.#missing(name, kinds, {
          editors: [name],
          kinds: kindPackages
            .filter(([, declared]) => declared.some((kind) => needed.has(kind)))
            .map(([kindPackage]) => kindPackage)
        });
      });
    const covered = new Set(editors.flatMap(({ adds }) => adds.kinds));

    return [
      ...editors,
      ...kindPackages
        .filter(([name]) => !covered.has(name))
        .map(([name, kinds]) => this.#missing(name, kinds, {
          editors: [],
          kinds: [name]
        }))
    ];
  }

  require(
    project: Pick<Project, "editors" | "kinds">
  ): void {
    const editors = Array.from(project.editors)
      .filter((editor) => !this.#editors.has(editor.package))
      .map((editor) => editor.name);
    const kinds = project.kinds.packages
      .map((kindPackage) => kindPackage.name)
      .filter((name) => !this.#kindPackages.has(name));
    const missing = [
      ...editors.length > 0 ? [`the editors ${editors.join(", ")}`] : [],
      ...kinds.length > 0 ? [`the kinds ${kinds.join(", ")}`] : []
    ];
    if (missing.length > 0) {
      throw new Error(`the studio build lacks ${missing.join(" and ")}`);
    }
  }

  #missing(
    name: string,
    kinds: readonly string[],
    adds: ProjectPackages
  ): MissingPackage {
    return {
      name,
      kinds: kinds.map((kind) => this.#kinds.get(kind)?.label ?? kind),
      adds
    };
  }
}
