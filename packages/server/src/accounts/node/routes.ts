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
  ADMIN_ROLE,
  AVATAR_MAX_BYTES,
  AVATAR_VERSION_PARAM,
  credentialsBodySchema,
  registrationBodySchema,
  type Account,
  type AccountReply,
  type CredentialsBody,
  type Member,
  type RegistrationBody
} from "@jolly-pixel/accounts";
import {
  AccountChangeRefusedError,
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
import type { RequestScoped } from "../../http/node/RequestScoped.ts";

// CONSTANTS
const kAvatarContentType = "image/webp";
const kImmutable = "public, max-age=31536000, immutable";
const kRevalidate = "no-cache";
const kBearer = "Bearer ";

export interface AccountsRoutesOptions {
  accounts: Accounts;
  realm: RequestScoped<AccountsRealm>;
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

interface LoginRoute {
  Body: CredentialsBody;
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

interface AvatarRoute {
  Params: {
    accountId: string;
  };
  Querystring: AvatarVersion;
}

interface AgentAvatarRoute {
  Params: {
    tokenId: string;
  };
  Querystring: AvatarVersion;
}

export async function accountsRoutes(
  app: FastifyInstance,
  options: AccountsRoutesOptions
): Promise<void> {
  const { accounts, realm } = options;
  const signedIn = authenticate(realm);
  const {
    register,
    login,
    join,
    logout,
    me,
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

      return {
        account: realm(request).admit(account.id)
      };
    }
  });
  app.route({
    method: join.method,
    url: join.path,
    handler: (request, reply) => {
      const joined = realm(request).join(
        sessionAccount(accounts, request).id
      );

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
      const creates = body.create && accounts.named(body.username) === null;
      if (invitation === undefined) {
        if (creates && projectRealm.joinMode === "invite") {
          throw new InvitationRequiredError();
        }
      }
      else {
        assertInvitation(accounts, projectRealm, invitation);
      }
      const resolved = await resolveAccount(accounts, body);
      if (invitation === undefined) {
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

      return sendTrustedSignIn(reply, request, accounts, {
        status: "active",
        created: resolved.created,
        account: acceptInvitation(accounts, projectRealm, resolved.account, invitation)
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
  const resolved = existing === null ?
    await provision(accounts, body) :
    { account: existing, created: false };
  if (resolved.account.owner) {
    throw new ApiError(
      403,
      "refused",
      "the owner signs in with its password"
    );
  }

  return resolved;
}

async function provision(
  accounts: Accounts,
  body: TrustedSignInRoute["Body"]
): Promise<ResolvedAccount> {
  if (!body.create) {
    throw new ApiError(
      404,
      "not-found",
      `no account is named "${body.username}"`
    );
  }
  try {
    return {
      account: await accounts.provision(body.username),
      created: true
    };
  }
  catch (error) {
    const raced = error instanceof UsernameTakenError ?
      accounts.named(body.username) :
      null;
    if (raced === null) {
      throw error;
    }

    return {
      account: raced,
      created: false
    };
  }
}

function assertInvitation(
  accounts: Accounts,
  realm: AccountsRealm,
  invitation: NonNullable<ProjectTrustedSignInRoute["Body"]["invitation"]>
): void {
  const inviter = accounts.named(invitation.invitedBy);
  if (inviter === null || realm.member(inviter.id)?.role !== ADMIN_ROLE) {
    throw new ApiError(
      403,
      "refused",
      `"${invitation.invitedBy}" is not an admin of the project`
    );
  }
  if (!realm.roles.has(invitation.role)) {
    throw new ApiError(
      403,
      "refused",
      `"${invitation.role}" is not a role of the project`
    );
  }
}

function acceptInvitation(
  accounts: Accounts,
  realm: AccountsRealm,
  account: Account,
  invitation: NonNullable<ProjectTrustedSignInRoute["Body"]["invitation"]>
): Member {
  const member = realm.member(account.id);
  if (member !== null) {
    return member;
  }
  const inviter = accounts.named(invitation.invitedBy);
  try {
    return realm.invite(inviter?.id ?? "", account.username, invitation.role);
  }
  catch (error) {
    if (error instanceof AccountChangeRefusedError) {
      throw new ApiError(403, "refused", error.message);
    }
    throw error;
  }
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

      return sendAvatar(reply, stored, request.query);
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

      return sendAvatar(reply, stored, request.query);
    }
  });
}

function sendAvatar(
  reply: FastifyReply,
  stored: StoredAvatar,
  query: AvatarVersion
): FastifyReply {
  const version = query[AVATAR_VERSION_PARAM];

  return reply
    .header("content-type", kAvatarContentType)
    .header(
      "cache-control",
      version === stored.hash ? kImmutable : kRevalidate
    )
    .header("cross-origin-resource-policy", "same-origin")
    .header("x-content-type-options", "nosniff")
    .send(stored.bytes);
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
