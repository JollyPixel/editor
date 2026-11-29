export interface ProjectEntry {
  slug: string;
  root: string;
}

export type FolderFiller = (root: string) => Promise<unknown>;

export interface ProjectRegistry {
  resolve(slug: string): Promise<string | null>;
  list(): Promise<ProjectEntry[]>;
  create(slug: string, fill: FolderFiller): Promise<string>;
  rename(slug: string, to: string): Promise<string>;
  remove(slug: string): Promise<void>;
}
