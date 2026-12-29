// Import Internal Dependencies
import type { ArchivedProjects } from "./ArchivedProjects.ts";

export interface ProjectEntry {
  slug: string;
  root: string;
}

export interface RecoveredProject {
  id: string;
  slug: string;
}

export type FolderFiller = (root: string) => Promise<unknown>;

export interface ProjectRegistry {
  /**
   * Where archived projects are kept, or `null` when the registry keeps none.
   */
  readonly archives: ArchivedProjects | null;
  resolve(slug: string): Promise<string | null>;
  list(): Promise<ProjectEntry[]>;
  create(slug: string, fill: FolderFiller): Promise<string>;
  rename(slug: string, to: string): Promise<string>;
  remove(slug: string): Promise<void>;
  discard(slug: string): Promise<void>;
  recover(project: RecoveredProject, fill: FolderFiller): Promise<string | null>;
}
