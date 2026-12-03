// Import Third-party Dependencies
import * as z from "zod";
import {
  JOIN_MODES,
  accountSchema
} from "@jolly-pixel/accounts";

// Import Internal Dependencies
import type { ApiRoute } from "../http/api.ts";

// CONSTANTS
export const PROJECTS_URL_PATH = "/api/projects/";
export const PROJECTS_ROUTES = {
  list: {
    method: "GET",
    path: ""
  },
  create: {
    method: "POST",
    path: ""
  },
  rename: {
    method: "POST",
    path: ":slug/rename"
  },
  remove: {
    method: "DELETE",
    path: ":slug"
  },
  import: {
    method: "POST",
    path: ":slug/import"
  }
} as const satisfies Record<string, ApiRoute>;
export const PROJECT_PAGES_PREFIX = "/p/";
export const PROJECTS_PAGE_DIR = "projects";
export const PROJECT_SLUG_PATTERN = /^[A-Za-z0-9][\w.-]*$/;
export const PROJECT_SLUG_MAX_LENGTH = 64;

export const projectMembershipSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("active"),
    role: z.string()
  }),
  z.object({
    status: z.literal("pending")
  })
]);

export const projectAccessSummarySchema = z.object({
  join: z.enum(JOIN_MODES),
  listed: z.boolean(),
  description: z.string()
});

export const projectSummarySchema = z.object({
  slug: z.string(),
  unavailable: z.string().nullable(),
  membership: projectMembershipSchema.nullable(),
  access: projectAccessSummarySchema.nullable()
});

export const projectsReplySchema = z.object({
  account: accountSchema.nullable(),
  claimed: z.boolean(),
  projects: z.array(projectSummarySchema)
});

export const projectRefSchema = z.object({
  slug: z.string().regex(PROJECT_SLUG_PATTERN).max(PROJECT_SLUG_MAX_LENGTH)
});

export type ProjectMembership = z.infer<typeof projectMembershipSchema>;
export type ProjectAccessSummary = z.infer<typeof projectAccessSummarySchema>;
export type ProjectSummary = z.infer<typeof projectSummarySchema>;
export type ProjectsReply = z.infer<typeof projectsReplySchema>;
export type ProjectRef = z.infer<typeof projectRefSchema>;
