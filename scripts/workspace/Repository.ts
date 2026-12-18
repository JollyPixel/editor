// Import Internal Dependencies
import type { WorkspaceProject } from "./WorkspaceProject.ts";

export interface Repository {
  readonly files: readonly string[];
  readonly tracked: readonly string[];
  readonly workspaces: readonly WorkspaceProject[];

  read(file: string): string | null;
  entries(directory: string): ReadonlySet<string> | null;
}
