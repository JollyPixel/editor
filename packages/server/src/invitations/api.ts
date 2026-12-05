// Import Third-party Dependencies
import * as z from "zod";
import {
  INVITATION_EMAIL_MAX_LENGTH,
  invitationSchema
} from "@jolly-pixel/accounts";

// Import Internal Dependencies
import type { ApiRoute } from "../http/api.ts";

// CONSTANTS
export const INVITATIONS_URL_PATH = "/api/invitations/";
export const INVITATIONS_ROUTES = {
  list: {
    method: "GET",
    path: ""
  },
  create: {
    method: "POST",
    path: ""
  },
  revoke: {
    method: "DELETE",
    path: ":invitationId"
  }
} as const satisfies Record<string, ApiRoute>;

export const createInvitationBodySchema = z.object({
  role: z.string().min(1).max(64),
  email: z.string().max(INVITATION_EMAIL_MAX_LENGTH).nullish()
});

export const createdInvitationReplySchema = z.object({
  invitation: invitationSchema,
  token: z.string()
});

export const invitationsReplySchema = z.object({
  invitations: z.array(invitationSchema)
});

export type CreateInvitationBody = z.infer<typeof createInvitationBodySchema>;
export type CreatedInvitationReply = z.infer<typeof createdInvitationReplySchema>;
export type InvitationsReply = z.infer<typeof invitationsReplySchema>;
