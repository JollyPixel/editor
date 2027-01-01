// Import Third-party Dependencies
import * as z from "zod";

// Import Internal Dependencies
import { memberSchema } from "../account/Account.ts";
import { ACCOUNTS_ERROR_CODES } from "../account/errors/AccountsError.ts";
import { guestSchema } from "../guest/Guest.ts";
import { ACCOUNTS_REQUEST_ERROR_CODES } from "./routes.ts";

const kInvitation = z.string().max(64).optional();

export const credentialsBodySchema = z.object({
  username: z.string(),
  password: z.string(),
  invitation: kInvitation
});

export const registrationBodySchema = credentialsBodySchema.extend({
  masterPassword: z.string().optional()
});

export const joinBodySchema = z.object({
  invitation: kInvitation
});

export const confirmationBodySchema = z.object({
  password: z.string()
});

export const confirmationReplySchema = z.object({
  confirmation: z.string()
});

export const accountReplySchema = z.object({
  account: memberSchema
});

export const guestReplySchema = z.object({
  guest: guestSchema
});

export const failureReplySchema = z.object({
  code: z.enum([
    ...ACCOUNTS_ERROR_CODES,
    ...ACCOUNTS_REQUEST_ERROR_CODES
  ]).catch("unknown"),
  message: z.string().optional().catch(undefined)
});

export type CredentialsBody = z.input<typeof credentialsBodySchema>;
export type RegistrationBody = z.input<typeof registrationBodySchema>;
export type JoinBody = z.input<typeof joinBodySchema>;
export type ConfirmationBody = z.input<typeof confirmationBodySchema>;
export type ConfirmationReply = z.input<typeof confirmationReplySchema>;
export type AccountReply = z.input<typeof accountReplySchema>;
export type GuestReply = z.input<typeof guestReplySchema>;
export type FailureReply = z.input<typeof failureReplySchema>;
