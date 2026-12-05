// Import Third-party Dependencies
import {
  INVITATION_PARAM,
  type Invitation
} from "@jolly-pixel/accounts";
import type { CreateInvitationBody } from "@jolly-pixel/server";

// Import Internal Dependencies
import { RemoteState } from "../api/RemoteState.ts";
import type { InvitationsClient } from "./InvitationsClient.ts";

export type InvitationsSource = Pick<InvitationsClient, "list" | "create" | "revoke">;

export interface CreatedInvitationLink {
  invitation: Invitation;
  /**
   * Opens the project with the invitation; shown only once.
   */
  url: string;
}

export class StudioInvitations extends RemoteState {
  #client: InvitationsSource;
  #projectUrl: string | undefined;
  #invitations: readonly Invitation[] = [];

  constructor(
    client: InvitationsSource,
    projectUrl?: string
  ) {
    super();
    this.#client = client;
    this.#projectUrl = projectUrl;
  }

  get invitations(): readonly Invitation[] {
    return this.#invitations;
  }

  async load(): Promise<void> {
    await this.latest(() => this.#client.list(), ({ invitations }) => {
      this.#invitations = invitations;
    });
  }

  async create(
    body: CreateInvitationBody
  ): Promise<CreatedInvitationLink | null> {
    const created = await this.run(() => this.#client.create(body), ({ invitation }) => {
      this.#invitations = [...this.#invitations, invitation];
    });
    if (created === null) {
      return null;
    }
    const url = new URL(this.#projectUrl ?? new URL(".", document.baseURI).href);
    url.search = "";
    url.hash = "";
    url.searchParams.set(INVITATION_PARAM, created.token);

    return {
      invitation: created.invitation,
      url: url.href
    };
  }

  async revoke(
    invitationId: string
  ): Promise<void> {
    await this.run(() => this.#client.revoke(invitationId), () => {
      this.#invitations = this.#invitations.filter(
        (invitation) => invitation.id !== invitationId
      );
    });
  }
}
