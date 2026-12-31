// Import Node.js Dependencies
import type { EventEmitter } from "node:events";

// Import Internal Dependencies
import type { ProjectLease } from "./OpenProjects.ts";

export interface ProjectLeases<TProject> {
  acquire(slug: string): Promise<ProjectLease<TProject>>;
}

export async function leaseUntilClosed<TProject>(
  projects: ProjectLeases<TProject>,
  slug: string,
  response: Pick<EventEmitter, "once">
): Promise<TProject | null> {
  let lease: ProjectLease<TProject> | null = null;
  let closed = false;
  response.once("close", () => {
    closed = true;
    lease?.[Symbol.dispose]();
  });
  lease = await projects.acquire(slug);
  if (closed) {
    lease[Symbol.dispose]();

    return null;
  }

  return lease.project;
}
