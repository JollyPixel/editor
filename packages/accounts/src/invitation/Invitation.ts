// Import Third-party Dependencies
import * as z from "zod";

// CONSTANTS
export const INVITATION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1_000;
export const INVITATION_PARAM = "invitation";
export const INVITATION_EMAIL_MAX_LENGTH = 254;

export const invitationEmailSchema = z
  .email()
  .max(INVITATION_EMAIL_MAX_LENGTH)
  .transform((email) => email.toLowerCase());

export const invitationSchema = z.object({
  id: z.string(),
  role: z.string(),
  email: z.string().nullable(),
  createdBy: z.string(),
  createdAt: z.number(),
  expiresAt: z.number()
});

export type Invitation = z.infer<typeof invitationSchema>;
