// Import Third-party Dependencies
import {
  INVITATIONS_ROUTES,
  createdInvitationReplySchema,
  invitationsReplySchema,
  type CreateInvitationBody,
  type CreatedInvitationReply,
  type InvitationsReply
} from "@jolly-pixel/server";

// Import Internal Dependencies
import {
  ApiEndpoint,
  type ApiEndpointOptions
} from "../api/ApiEndpoint.ts";

export class InvitationsClient {
  #endpoint: ApiEndpoint;

  constructor(
    options: ApiEndpointOptions
  ) {
    this.#endpoint = new ApiEndpoint(options);
  }

  list(): Promise<InvitationsReply> {
    return this.#endpoint.json(INVITATIONS_ROUTES.list, invitationsReplySchema);
  }

  create(
    body: CreateInvitationBody
  ): Promise<CreatedInvitationReply> {
    return this.#endpoint.json(INVITATIONS_ROUTES.create, createdInvitationReplySchema, {
      body
    });
  }

  async revoke(
    invitationId: string
  ): Promise<void> {
    await this.#endpoint.send(INVITATIONS_ROUTES.revoke, {
      params: {
        invitationId
      }
    });
  }
}
