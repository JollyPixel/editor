// Import Third-party Dependencies
import * as z from "zod";

// CONSTANTS
export const GUEST_PARAM = "guest";
const kSubjectPrefix = "guest:";

export const guestSchema = z.object({
  id: z.string(),
  username: z.string()
});

export type Guest = z.infer<typeof guestSchema>;

export function guestSubject(
  guestId: string
): string {
  return kSubjectPrefix + guestId;
}

export function asksAsGuest(
  url: string
): boolean {
  const { searchParams } = new URL(url, "http://localhost");

  return searchParams.has(GUEST_PARAM);
}

export function isGuestSubject(
  subject: string
): boolean {
  return subject.startsWith(kSubjectPrefix);
}
