// Import Node.js Dependencies
import {
  createHash,
  timingSafeEqual
} from "node:crypto";

// Import Third-party Dependencies
import type {
  FastifyInstance,
  FastifyReply,
  FastifyRequest
} from "fastify";
import {
  ACCOUNTS_ROUTES,
  AVATAR_MAX_BYTES,
  AVATAR_VERSION_PARAM,
  confirmationBodySchema,
  credentialsBodySchema,
  joinBodySchema,
  registrationBodySchema,
  type Account,
  type AccountReply,
  type ConfirmationBody,
  type ConfirmationReply,
  type CredentialsBody,
  type GuestReply,
  type JoinBody,
  type RegistrationBody
} from "@jolly-pixel/accounts";
import {
  InvitationRequiredError,
  UsernameTakenError,
  type Accounts,
  type AccountsRealm,
  type Requester,
  type SignIn,
  type StoredAvatar
} from "@jolly-pixel/accounts/node";
import type * as z from "zod";

// Import Internal Dependencies
import {
  TRUSTED_SIGN_IN_ROUTES,
  TRUSTED_SIGN_IN_SECRET_MIN_LENGTH,
  projectTrustedSignInBodySchema,
  trustedSignInBodySchema,
  type TrustedSignInReply
} from "../api.ts";
import {
  authenticate,
  sessionAccount,
  signedInAccount
} from "../../http/node/authentication.ts";
import {
  BINARY_BODY_SCHEMA,
  binaryUpload
} from "../../http/node/binaryUpload.ts";
import { ApiError } from "../../http/node/errors/ApiError.ts";
import type { ProjectGuests } from "../../guests/node/ProjectGuests.ts";
import type { RequestScoped } from "../../http/node/RequestScoped.ts";
import { sendUnlessFresh } from "../../http/node/sendUnlessFresh.ts";

// CONSTANTS
const kAvatarContentType = "image/webp";
const kImmutable = "public, max-age=31536000, immutable";
const kRevalidate = "no-cache";
const kBearer = "Bearer ";

export interface AccountsRoutesOptions {
  accounts: Accounts;
  realm: RequestScoped<AccountsRealm>;
  guests: RequestScoped<ProjectGuests>;
}

export interface ServerAccountsRoutesOptions {
  accounts: Accounts;
}

export interface TrustedSignInRoutesOptions {
  accounts: Accounts;
  secret: string;
}

export interface ProjectTrustedSignInRoutesOptions
  extends TrustedSignInRoutesOptions {
  realm: RequestScoped<AccountsRealm>;
}

interface RegisterRoute {
  Body: RegistrationBody;
}

interface ConfirmRoute {
  Body: ConfirmationBody;
}

interface LoginRoute {
  Body: CredentialsBody;
}

interface JoinRoute {
  Body: JoinBody | null | undefined;
}

interface TrustedSignInRoute {
  Body: z.output<typeof trustedSignInBodySchema>;
}

interface ProjectTrustedSignInRoute {
  Body: z.output<typeof projectTrustedSignInBodySchema>;
}

interface ResolvedAccount {
  account: Account;
  created: boolean;
}

interface ReplaceAvatarRoute {
  Body: Uint8Array;
}

interface AvatarVersion {
  [AVATAR_VERSION_PARAM]?: string | string[];
}

interface VersionedAvatarRoute {
  Querystring: AvatarVersion;
}

interface AvatarRoute extends VersionedAvatarRoute {
  Params: {
    accountId: string;
  };
}

interface AgentAvatarRoute extends VersionedAvatarRoute {
  Params: {
    tokenId: string;
  };
}

export async function accountsRoutes(
  app: FastifyInstance,
  options: AccountsRoutesOptions
): Promise<void> {
  const { accounts, realm, guests } = options;
  const signedIn = authenticate(realm);
  const {
    register,
    login,
    join,
    logout,
    me,
    guest: guestRoute,
    replaceAvatar
  } = ACCOUNTS_ROUTES;

  app.route<RegisterRoute>({
    method: register.method,
    url: register.path,
    schema: {
      body: registrationBodySchema
    },
    handler: async(request, reply) => {
      const registration = await realm(request).register(
        request.body,
        requester(request)
      );

      return registration.status === "pending" ?
        reply.code(202).header("set-cookie", registration.cookie).send() :
        sendSignIn(reply.code(201), registration);
    }
  });
  app.route<LoginRoute>({
    method: login.method,
    url: login.path,
    schema: {
      body: credentialsBodySchema
    },
    handler: async(request, reply): Promise<AccountReply> => {
      const { account, cookie } = await accounts.login(
        request.body,
        requester(request)
      );
      reply.header("set-cookie", cookie);
      const { invitation } = request.body;

      return {
        account: invitation === undefined ?
          realm(request).admit(account.id) :
          realm(request).redeem(invitation, account.id)
      };
    }
  });
  app.route<JoinRoute>({
    method: join.method,
    url: join.path,
    schema: {
      body: joinBodySchema.nullish()
    },
    handler: (request, reply) => {
      const accountId = sessionAccount(accounts, request).id;
      const invitation = request.body?.invitation;
      if (invitation !== undefined) {
        return reply.code(201).send({
          account: realm(request).redeem(invitation, accountId)
        } satisfies AccountReply);
      }
      const joined = realm(request).join(accountId);

      return joined.status === "pending" ?
        reply.code(202).send() :
        reply.code(201).send({
          account: joined.account
        } satisfies AccountReply);
    }
  });
  app.route({
    method: logout.method,
    url: logout.path,
    handler: (request, reply) => reply
      .code(204)
      .header("set-cookie", accounts.signOut(requester(request)))
      .send()
  });
  app.route({
    method: me.method,
    url: me.path,
    handler: (request): AccountReply => {
      return {
        account: realm(request).admit(sessionAccount(accounts, request).id)
      };
    }
  });
  app.route({
    method: guestRoute.method,
    url: guestRoute.path,
    handler: (request, reply): GuestReply => {
      const { guest, cookie } = guests(request).enter(requester(request));
      reply.header("set-cookie", cookie);

      return { guest };
    }
  });
  confirmRoute(app, accounts);
  avatarRoute(app, accounts);

  await binaryUpload(app, (upload) => {
    upload.route<ReplaceAvatarRoute>({
      method: replaceAvatar.method,
      url: replaceAvatar.path,
      bodyLimit: AVATAR_MAX_BYTES,
      schema: {
        body: BINARY_BODY_SCHEMA
      },
      preParsing: signedIn,
      handler: async(request): Promise<AccountReply> => {
        const { id, role } = signedInAccount(request);

        return {
          account: {
            ...await accounts.replaceAvatar(id, request.body),
            role
          }
        };
      }
    });
  });
}

export async function serverAccountsRoutes(
  app: FastifyInstance,
  options: ServerAccountsRoutesOptions
): Promise<void> {
  const { accounts } = options;
  const {
    register,
    login,
    logout,
    me
  } = ACCOUNTS_ROUTES;

  app.route<RegisterRoute>({
    method: register.method,
    url: register.path,
    schema: {
      body: registrationBodySchema
    },
    handler: async(request, reply) => sendSignIn(
      reply.code(201),
      await accounts.claim(request.body, requester(request))
    )
  });
  app.route<LoginRoute>({
    method: login.method,
    url: login.path,
    schema: {
      body: credentialsBodySchema
    },
    handler: async(request, reply) => sendSignIn(
      reply,
      await accounts.login(request.body, requester(request))
    )
  });
  app.route({
    method: me.method,
    url: me.path,
    handler: (request) => {
      return {
        account: sessionAccount(accounts, request)
      };
    }
  });
  app.route({
    method: logout.method,
    url: logout.path,
    handler: (request, reply) => reply
      .code(204)
      .header("set-cookie", accounts.signOut(requester(request)))
      .send()
  });
  confirmRoute(app, accounts);
  avatarRoute(app, accounts);
}

export async function trustedSignInRoutes(
  app: FastifyInstance,
  options: TrustedSignInRoutesOptions
): Promise<void> {
  const { accounts } = options;
  app.addHook("onRequest", verifySecret(options.secret));

  app.route<TrustedSignInRoute>({
    method: TRUSTED_SIGN_IN_ROUTES.signIn.method,
    url: TRUSTED_SIGN_IN_ROUTES.signIn.path,
    schema: {
      body: trustedSignInBodySchema
    },
    handler: async(request, reply) => {
      const resolved = await resolveAccount(accounts, request.body);

      return sendTrustedSignIn(reply, request, accounts, {
        status: "active",
        ...resolved
      });
    }
  });
}

export async function projectTrustedSignInRoutes(
  app: FastifyInstance,
  options: ProjectTrustedSignInRoutesOptions
): Promise<void> {
  const { accounts, realm } = options;
  app.addHook("onRequest", verifySecret(options.secret));

  app.route<ProjectTrustedSignInRoute>({
    method: TRUSTED_SIGN_IN_ROUTES.signIn.method,
    url: TRUSTED_SIGN_IN_ROUTES.signIn.path,
    schema: {
      body: projectTrustedSignInBodySchema
    },
    handler: async(request, reply) => {
      const { invitation, ...body } = request.body;
      const projectRealm = realm(request);
      if (invitation === undefined) {
        if (body.create && projectRealm.joinMode === "invite") {
          throw new InvitationRequiredError();
        }
        const resolved = await resolveAccount(accounts, body);
        const joined = projectRealm.join(resolved.account.id);

        return sendTrustedSignIn(reply, request, accounts, joined.status === "pending" ?
          {
            status: "pending",
            ...resolved
          } :
          {
            status: "active",
            created: resolved.created,
            account: joined.account
          });
      }
      projectRealm.invitation(invitation.token, invitation.emails);
      const resolved = await resolveAccount(accounts, body);

      return sendTrustedSignIn(reply, request, accounts, {
        status: "active",
        created: resolved.created,
        account: projectRealm.redeem(
          invitation.token,
          resolved.account.id,
          invitation.emails
        )
      });
    }
  });
}

function verifySecret(
  secret: string
): (request: FastifyRequest) => Promise<void> {
  if (secret.length < TRUSTED_SIGN_IN_SECRET_MIN_LENGTH) {
    throw new TypeError(
      `the trusted sign-in secret needs ${TRUSTED_SIGN_IN_SECRET_MIN_LENGTH} characters or more`
    );
  }
  const expected = digest(secret);

  return async(request) => {
    const header = request.headers.authorization ?? "";
    const given = header.startsWith(kBearer) ? header.slice(kBearer.length) : "";
    if (!timingSafeEqual(digest(given), expected)) {
      throw new ApiError(
        401,
        "unauthenticated",
        "the trusted sign-in secret is missing or wrong"
      );
    }
  };
}

function digest(
  value: string
): Buffer {
  return createHash("sha256").update(value).digest();
}

async function resolveAccount(
  accounts: Accounts,
  body: TrustedSignInRoute["Body"]
): Promise<ResolvedAccount> {
  if (!accounts.claimed) {
    throw new ApiError(
      409,
      "refused",
      "the server has no owner: its first account registers with a password"
    );
  }
  const existing = accounts.named(body.username);
  if (body.create) {
    if (existing !== null) {
      throw new UsernameTakenError(body.username);
    }

    return {
      account: await accounts.provision(body.username),
      created: true
    };
  }
  if (existing === null) {
    throw new ApiError(
      404,
      "not-found",
      `no account is named "${body.username}"`
    );
  }
  if (existing.owner || accounts.hasPassword(existing.id)) {
    throw new ApiError(
      403,
      "refused",
      "this account signs in with its password"
    );
  }

  return {
    account: existing,
    created: false
  };
}

function sendTrustedSignIn(
  reply: FastifyReply,
  request: FastifyRequest,
  accounts: Accounts,
  signIn: TrustedSignInReply
): FastifyReply {
  const { cookie } = accounts.openSession(
    signIn.account.id,
    request.protocol === "https"
  );
  let status = signIn.created ? 201 : 200;
  if (signIn.status === "pending") {
    status = 202;
  }

  return reply
    .code(status)
    .header("set-cookie", cookie)
    .send(signIn satisfies TrustedSignInReply);
}

function avatarRoute(
  app: FastifyInstance,
  accounts: Accounts
): void {
  const { avatar, agentAvatar } = ACCOUNTS_ROUTES;

  app.route<AvatarRoute>({
    method: avatar.method,
    url: avatar.path,
    handler: (request, reply) => {
      const stored = accounts.avatar(request.params.accountId);
      if (stored === null) {
        throw new ApiError(404, "not-found", "the account has no avatar");
      }

      return sendAvatar(request, reply, stored);
    }
  });
  app.route<AgentAvatarRoute>({
    method: agentAvatar.method,
    url: agentAvatar.path,
    handler: (request, reply) => {
      const stored = accounts.agentAvatar(request.params.tokenId);
      if (stored === null) {
        throw new ApiError(404, "not-found", "the agent has no avatar");
      }

      return sendAvatar(request, reply, stored);
    }
  });
}

function sendAvatar(
  request: FastifyRequest<VersionedAvatarRoute>,
  reply: FastifyReply,
  stored: StoredAvatar
): FastifyReply {
  const version = request.query[AVATAR_VERSION_PARAM];
  reply
    .header("content-type", kAvatarContentType)
    .header(
      "cache-control",
      version === stored.hash ? kImmutable : kRevalidate
    )
    .header("cross-origin-resource-policy", "same-origin")
    .header("x-content-type-options", "nosniff");

  return sendUnlessFresh(request, reply, `"${stored.hash}"`, stored.bytes);
}

function confirmRoute(
  app: FastifyInstance,
  accounts: Accounts
): void {
  const { confirm } = ACCOUNTS_ROUTES;

  app.route<ConfirmRoute>({
    method: confirm.method,
    url: confirm.path,
    schema: {
      body: confirmationBodySchema
    },
    handler: async(request): Promise<ConfirmationReply> => {
      return {
        confirmation: await accounts.confirmPassword(
          sessionAccount(accounts, request).id,
          request.body,
          requester(request)
        )
      };
    }
  });
}

function requester(
  request: FastifyRequest
): Requester {
  return {
    address: request.ip,
    secure: request.protocol === "https",
    headers: request.headers
  };
}

function sendSignIn(
  reply: FastifyReply,
  signIn: SignIn
): FastifyReply {
  return reply
    .header("set-cookie", signIn.cookie)
    .send({
      account: signIn.account
    });
}
