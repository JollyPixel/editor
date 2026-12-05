// Import Third-party Dependencies
import * as z from "zod";
import {
  accountSchema,
  memberSchema
} from "@jolly-pixel/accounts";

// Import Internal Dependencies
import type { ApiRoute } from "../http/api.ts";

// CONSTANTS
export const TRUSTED_SIGN_IN_ROUTES = {
  signIn: {
    method: "POST",
    path: "trusted"
  }
} as const satisfies Record<string, ApiRoute>;
export const TRUSTED_SIGN_IN_SECRET_MIN_LENGTH = 32;

const kName = z.string().min(1).max(64);

export const trustedSignInBodySchema = z.strictObject({
  username: kName,
  create: z.boolean().default(false)
});

export const projectTrustedSignInBodySchema = z.strictObject({
  ...trustedSignInBodySchema.shape,
  invitation: z.strictObject({
    token: z.string().min(1).max(64),
    emails: z.array(z.string().max(254)).max(20).default([])
  }).optional()
});

export const trustedSignInReplySchema = z.object({
  status: z.enum(["active", "pending"]),
  created: z.boolean(),
  account: z.union([memberSchema, accountSchema])
});

export type TrustedSignInBody = z.input<typeof trustedSignInBodySchema>;
export type ProjectTrustedSignInBody = z.input<
  typeof projectTrustedSignInBodySchema
>;
export type TrustedSignInReply = z.infer<typeof trustedSignInReplySchema>;
