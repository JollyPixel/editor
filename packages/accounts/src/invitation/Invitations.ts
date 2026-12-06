// Import Node.js Dependencies
import { randomUUID } from "node:crypto";

// Import Internal Dependencies
import type { AccountRoles } from "../auth/AccountRoles.ts";
import { SecretToken } from "../auth/SecretToken.ts";
import type { MemberDirectory } from "../realm/MemberDirectory.ts";
import {
  INVITATION_LIFETIME_MS,
  invitationEmailSchema,
  type Invitation
} from "./Invitation.ts";
import type { InvitationRepository } from "./InvitationRepository.ts";
import { InvitationNotFoundError } from "./errors/InvitationNotFoundError.ts";
import { InvitationRefusedError } from "./errors/InvitationRefusedError.ts";

export interface InvitationCreation {
  role: string;
  /**
   * Only an account whose identity provider vouches for this address may
   * use the invitation. Without it, whoever holds the link may.
   */
  email?: string | null;
}

export interface CreatedInvitation {
  invitation: Invitation;
  /**
   * The credential of the link. Only its digest is stored, so it cannot be
   * read again.
   */
  token: string;
}

export class Invitations {
  #repository: InvitationRepository;
  #members: MemberDirectory;

  constructor(
    repository: InvitationRepository,
    members: MemberDirectory
  ) {
    this.#repository = repository;
    this.#members = members;
  }

  create(
    actorId: string,
    creation: InvitationCreation
  ): CreatedInvitation {
    this.#assertAdmin(actorId);
    if (!this.#members.roles.has(creation.role)) {
      throw new InvitationRefusedError(`"${creation.role}" is not a role of the project`);
    }
    const email = parseEmail(creation.email);
    const now = Date.now();
    const token = SecretToken.mint();
    const invitation: Invitation = {
      id: randomUUID(),
      role: creation.role,
      email,
      createdBy: actorId,
      createdAt: now,
      expiresAt: now + INVITATION_LIFETIME_MS
    };
    this.#repository.deleteExpired(now);
    this.#repository.insert(invitation, token);
    this.#members.events.emit("activity", {
      type: "invitation-created",
      actorId,
      invitationId: invitation.id,
      role: invitation.role
    });

    return {
      invitation,
      token: token.value
    };
  }

  pending(
    actorId: string
  ): Invitation[] {
    this.#assertAdmin(actorId);

    return this.#repository
      .live(Date.now())
      .filter((invitation) => this.#members.isAdmin(invitation.createdBy));
  }

  revoke(
    actorId: string,
    invitationId: string
  ): Invitation {
    this.#assertAdmin(actorId);
    const invitation = this.#repository.byId(invitationId, Date.now());
    if (invitation === null) {
      throw new InvitationNotFoundError();
    }
    this.#repository.delete(invitation.id);
    this.#members.events.emit("activity", {
      type: "invitation-revoked",
      actorId,
      invitationId: invitation.id,
      role: invitation.role
    });

    return invitation;
  }

  #assertAdmin(
    actorId: string
  ): void {
    if (!this.#members.isAdmin(actorId)) {
      throw new InvitationRefusedError("only an admin manages invitations");
    }
  }
}

export function assertRedeemable(
  invitation: Invitation,
  verifiedEmails: readonly string[],
  roles: AccountRoles
): void {
  if (
    invitation.email !== null &&
    !verifiedEmails.some((email) => email.toLowerCase() === invitation.email)
  ) {
    throw new InvitationRefusedError(
      "the invitation is for another email address"
    );
  }
  if (!roles.has(invitation.role)) {
    throw new InvitationRefusedError(
      `the invited role "${invitation.role}" is no longer a role of the project`
    );
  }
}

function parseEmail(
  email: string | null | undefined
): string | null {
  if (email === undefined || email === null || email.trim() === "") {
    return null;
  }
  const parsed = invitationEmailSchema.safeParse(email.trim());
  if (!parsed.success) {
    throw new InvitationRefusedError(`"${email}" is not an email address`);
  }

  return parsed.data;
}
