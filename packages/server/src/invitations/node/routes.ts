// Import Third-party Dependencies
import type { FastifyInstance } from "fastify";
import type {
  Accounts,
  AccountsRealm
} from "@jolly-pixel/accounts/node";

// Import Internal Dependencies
import {
  confirmChange,
  signedInAccount
} from "../../http/node/authentication.ts";
import type { RequestScoped } from "../../http/node/RequestScoped.ts";
import {
  INVITATIONS_ROUTES,
  createInvitationBodySchema,
  type CreateInvitationBody,
  type CreatedInvitationReply,
  type InvitationsReply
} from "../api.ts";

export interface InvitationsRoutesOptions {
  accounts: Accounts;
  realm: RequestScoped<AccountsRealm>;
}

interface CreateInvitationRoute {
  Body: CreateInvitationBody;
}

interface RevokeInvitationRoute {
  Params: {
    invitationId: string;
  };
}

export async function invitationsRoutes(
  app: FastifyInstance,
  options: InvitationsRoutesOptions
): Promise<void> {
  const { list, create, revoke } = INVITATIONS_ROUTES;

  app.route({
    method: list.method,
    url: list.path,
    handler: (request): InvitationsReply => {
      return {
        invitations: options.realm(request).invitations.pending(
          signedInAccount(request).id
        )
      };
    }
  });
  app.route<CreateInvitationRoute>({
    method: create.method,
    url: create.path,
    schema: {
      body: createInvitationBodySchema
    },
    handler: (request, reply) => {
      const admin = signedInAccount(request);
      const created = options.realm(request).invitations.create(
        admin.id,
        request.body,
        confirmChange(options.accounts, admin, request)
      );

      return reply.code(201).send(created satisfies CreatedInvitationReply);
    }
  });
  app.route<RevokeInvitationRoute>({
    method: revoke.method,
    url: revoke.path,
    handler: (request, reply) => {
      options.realm(request).invitations.revoke(
        signedInAccount(request).id,
        request.params.invitationId
      );

      return reply.code(204).send();
    }
  });
}
