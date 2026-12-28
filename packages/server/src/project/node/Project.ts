// Import Node.js Dependencies
import { randomUUID } from "node:crypto";
import path from "node:path";

// Import Third-party Dependencies
import * as z from "zod";
import {
  PackageResolver,
  ProjectFile,
  ProjectKinds,
  type PackageResolverOptions,
  type ProjectFileData,
  type ProjectFileOpenOptions
} from "@jolly-pixel/asset-server/node";
import type {
  GameSection,
  LoopSection,
  PhysicsSection,
  RuntimeOptions
} from "@jolly-pixel/game";
import { PhysicsPackages } from "@jolly-pixel/game/node";

// Import Internal Dependencies
import { EditorPackages } from "../../editors/node/EditorPackages.ts";
import { PrivateFiles } from "./PrivateFiles.ts";
import {
  DEFAULT_ACCESS,
  ProjectAccess
} from "./ProjectAccess.ts";
import {
  DEFAULT_PROJECT_SECTIONS,
  projectSectionsSchema,
  type AuditSection,
  type ProjectSections,
  type SnapshotSection
} from "../ProjectSections.ts";
import { KindFilter } from "../KindFilter.ts";
import type { KindOptions } from "../KindOptions.ts";
import { kindRuntimeOptions } from "./kindOptionSections.ts";

// CONSTANTS
export const DEFAULT_PROJECT_FILE: ProjectFileData = {
  version: 1,
  access: DEFAULT_ACCESS
};
const kEditorsSchema = z.object({
  editors: z.array(z.string().min(1)).default([])
});
const kIdSchema = z.object({
  id: z.uuid()
});

export interface ProjectOpenOptions extends ProjectFileOpenOptions {
  /**
   * Where the editors and kinds of the project file resolve when the project
   * does not install them.
   * @default {}
   */
  packages?: PackageResolverOptions;
  /**
   * The project file written when the root holds none.
   * @default DEFAULT_PROJECT_FILE
   */
  template?: ProjectFileData;
}

export interface ProjectPackages {
  editors: readonly string[];
  kinds: readonly string[];
}

export type ProjectValueSection = Exclude<keyof ProjectSections, "kindFilter">;

type ProjectValueSections = Pick<ProjectSections, ProjectValueSection>;

interface ParsedSections {
  access: ProjectAccess;
  kindFilter: KindFilter;
  values: ProjectValueSections;
}

export class Project {
  readonly file: ProjectFile;
  readonly editors: EditorPackages;
  readonly kinds: ProjectKinds;
  readonly privateFiles: PrivateFiles;
  readonly physicsPackages: PhysicsPackages;

  #parsedFrom: unknown = null;
  #sections: ParsedSections | null = null;

  static resolver(
    root: string,
    packages: PackageResolverOptions = {}
  ): PackageResolver {
    return new PackageResolver(root, packages);
  }

  static findId(
    file: ProjectFile
  ): string | null {
    const parsed = kIdSchema.safeParse(file.data);

    return parsed.success ? parsed.data.id : null;
  }

  static async open(
    root: string,
    options: ProjectOpenOptions = {}
  ): Promise<Project> {
    const {
      packages,
      template = DEFAULT_PROJECT_FILE,
      ...fileOptions
    } = options;
    const file = await ProjectFile.open(
      root,
      template,
      fileOptions
    );
    if (Project.findId(file) === null) {
      await file.replace({
        id: randomUUID()
      });
    }

    return Project.#load(file, Project.resolver(file.root, packages));
  }

  static async #load(
    file: ProjectFile,
    resolver: PackageResolver
  ): Promise<Project> {
    const { editors } = parseFile(kEditorsSchema, file);
    const project = new Project(
      file,
      await EditorPackages.read(editors, resolver),
      await ProjectKinds.load(file, { resolver })
    );
    project.#parsed();

    return project;
  }

  constructor(
    file: ProjectFile,
    editors: EditorPackages,
    kinds: ProjectKinds
  ) {
    this.file = file;
    this.editors = editors;
    this.kinds = kinds;
    this.physicsPackages = new PhysicsPackages(file.root);
    this.privateFiles = new PrivateFiles(
      file.root,
      kinds.descriptors().map((descriptor) => descriptor.extension)
    );
  }

  get id(): string {
    return parseFile(kIdSchema, this.file).id;
  }

  get name(): string {
    return path.basename(this.file.root);
  }

  get packages(): ProjectPackages {
    return {
      editors: parseFile(kEditorsSchema, this.file).editors,
      kinds: [...this.file.kinds.keys()]
    };
  }

  async addPackages(
    added: ProjectPackages
  ): Promise<void> {
    const { editors, kinds } = this.packages;
    const sections = {
      editors: [...new Set([...editors, ...added.editors])],
      kinds: Object.fromEntries(
        [...new Set([...kinds, ...added.kinds])].map(
          (name) => [name, this.file.kinds.get(name) ?? {}]
        )
      )
    };
    await Project.#load(
      new ProjectFile(
        this.file.root,
        {
          ...this.file.data,
          ...sections,
          version: 1
        },
        { inMemory: true }
      ),
      this.kinds.resolver
    );
    await this.file.replace(sections);
  }

  assetIgnores(): string[] {
    return this.kinds.resolver.ignoreGlobs([
      ...Array.from(this.editors, (editor) => editor.package),
      ...this.kinds.packages.map((kindPackage) => kindPackage.name)
    ]);
  }

  get access(): ProjectAccess {
    return this.#parsed().access;
  }

  get kindFilter(): KindFilter {
    return this.#parsed().kindFilter;
  }

  get game(): GameSection {
    return this.section("game");
  }

  get physics(): PhysicsSection {
    return this.section("physics");
  }

  get loop(): LoopSection {
    return this.section("loop");
  }

  get runtimeOptions(): RuntimeOptions {
    return kindRuntimeOptions(this.kinds.packages);
  }

  get snapshot(): SnapshotSection {
    return this.section("snapshot");
  }

  get audit(): AuditSection {
    return this.section("audit");
  }

  section<TName extends ProjectValueSection>(
    name: TName
  ): ProjectValueSections[TName] {
    return structuredClone(this.#parsed().values[name]);
  }

  sections(): ProjectSections {
    const { kindFilter, values } = this.#parsed();

    return {
      kindFilter: kindFilter.toJSON(),
      ...structuredClone(values)
    };
  }

  kindOptions(): KindOptions {
    return Object.fromEntries(
      this.kinds.packages.map(
        (kindPackage) => [kindPackage.name, structuredClone(kindPackage.options)]
      )
    );
  }

  #parsed(): ParsedSections {
    const data = this.file.data;
    if (this.#sections === null || this.#parsedFrom !== data) {
      this.#sections = this.#parse();
      this.#parsedFrom = data;
    }

    return this.#sections;
  }

  #parse(): ParsedSections {
    const { kindFilter, ...values } = parseFile(projectSectionsSchema, this.file);
    const known = new Set(
      this.kinds.descriptors().map((descriptor) => descriptor.kind)
    );

    return {
      access: ProjectAccess.read(this.file.data, this.file.path),
      kindFilter: new KindFilter(
        kindFilter.hidden.filter((kind) => known.has(kind))
      ),
      values
    };
  }
}

function parseFile<TSchema extends z.ZodType>(
  schema: TSchema,
  file: ProjectFile
): z.infer<TSchema> {
  const parsed = schema.safeParse({
    ...DEFAULT_PROJECT_SECTIONS,
    ...file.data
  });
  if (!parsed.success) {
    throw new TypeError(
      `"${file.path}" is invalid:\n${z.prettifyError(parsed.error)}`
    );
  }

  return parsed.data;
}
