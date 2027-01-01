// Import Node.js Dependencies
import { randomUUID } from "node:crypto";
import type { IncomingHttpHeaders } from "node:http";

// Import Third-party Dependencies
import {
  GUEST_USERNAME,
  type AuthenticationProvider,
  type AuthenticationRequest,
  type PeerIdentity,
  type PeerMetadata,
  type PeerProfileMetadata
} from "@jolly-pixel/network";

// Import Internal Dependencies
import type { AccountActivity } from "./AccountActivity.ts";
import type {
  Requester,
  SignIn
} from "./Accounts.ts";
import {
  GUEST_ROLE,
  type Member
} from "./account/Account.ts";
import { Username } from "./account/Username.ts";
import {
  AGENT_TOKEN_VIA,
  agentTokenSubject,
  type AgentProfile
} from "./agent/AgentToken.ts";
import { AgentTokens } from "./agent/AgentTokens.ts";
import type { AccountRoles } from "./auth/AccountRoles.ts";
import type { ConfirmChange } from "./auth/ConfirmChange.ts";
import { parseCredentials } from "./auth/parseCredentials.ts";
import type { PasswordConfirmations } from "./auth/PasswordConfirmations.ts";
import type {
  CredentialsBody,
  RegistrationBody
} from "./http/routes.schema.ts";
import { asksAsGuest } from "./guest/Guest.ts";
import type { Guests } from "./guest/Guests.ts";
import type { Invitation } from "./invitation/Invitation.ts";
import { Invitations } from "./invitation/Invitations.ts";
import type { JoinMode } from "./realm/JoinMode.ts";
import type { MemberDirectory } from "./realm/MemberDirectory.ts";
import type { RegistrationResult } from "./registration/RegistrationResult.ts";
import { AccountsExtension } from "./room/AccountsExtension.ts";
import type { CookieSessions } from "./session/CookieSessions.ts";
import {
  SHARE_LINK_VIA,
  shareLinkSubject
} from "./share/ShareLink.ts";
import { ShareLinks } from "./share/ShareLinks.ts";
import type { AccountsDatabase } from "./store/AccountsDatabase.ts";

export interface AccountsRealmOptions {
  roles: AccountRoles;
  /**
   * @default "request"
   */
  join?: JoinMode;
  /**
   * Lets people without an account enter with the built-in guest role.
   * @default false
   */
  guests?: boolean;
  /**
   * Access requests allowed to wait at once.
   * @default 20
   */
  maxRequests?: number;
}

export interface MemberSignIn extends SignIn {
  account: Member;
}

export type SignInRegistration =
  | (MemberSignIn & {
    status: "active";
  })
  | {
    status: "pending";
    /**
     * `Set-Cookie` header value of a server-wide session: the project still
     * refuses it until an admin approves the request.
     */
    cookie: string;
  };

export interface AccountsRealmParts {
  members: MemberDirectory;
  sessions: CookieSessions;
  confirmations: PasswordConfirmations;
  guests: Guests;
  database: AccountsDatabase;
  closed: () => void;
}

export class AccountsRealm implements AuthenticationProvider, Disposable {
  readonly id: string;
  readonly extension: AccountsExtension;
  readonly shareLinks: ShareLinks;
  readonly agentTokens: AgentTokens;
  readonly invitations: Invitations;
  readonly guests: Guests;

  #members: MemberDirectory;
  #sessions: CookieSessions;
  #closed: () => void;

  constructor(
    parts: AccountsRealmParts
  ) {
    this.id = parts.members.realmId;
    this.#members = parts.members;
    this.#sessions = parts.sessions;
    this.#closed = parts.closed;
    const store = parts.database.realm(this.id);
    this.extension = new AccountsExtension(
      parts.members,
      parts.confirmations
    );
    this.shareLinks = new ShareLinks(store.shareLinks, parts.members);
    this.agentTokens = new AgentTokens(
      store.agentTokens,
      parts.database.agentAvatars,
      parts.members
    );
    this.invitations = new Invitations(store.invitations, parts.members);
    this.guests = parts.guests;
  }

  get roles(): AccountRoles {
    return this.#members.roles;
  }

  get joinMode(): JoinMode {
    return this.#members.joinMode;
  }

  replaceRoles(
    roles: AccountRoles,
    renamed?: ReadonlyMap<string, string>
  ): void {
    this.#members.replaceRoles(roles, renamed);
  }

  replaceJoin(
    join: JoinMode
  ): void {
    this.#members.replaceJoin(join);
  }

  holders(
    role: string
  ): string[] {
    return this.#members.holders(role);
  }

  revokeHolders(
    role: string
  ): void {
    this.#members.revokeHolders(role);
  }

  member(
    accountId: string
  ): Member | null {
    return this.#members.member(accountId);
  }

  async register(
    body: RegistrationBody,
    requester: Requester
  ): Promise<SignInRegistration> {
    const registration = await this.#members.register(
      {
        ...parseCredentials(body),
        options: {
          masterPassword: body.masterPassword,
          invitation: body.invitation
        }
      },
      requester.address
    );
    if (registration.status === "pending") {
      return {
        status: "pending",
        cookie: this.#sessions.open(registration.accountId, requester.secure)
      };
    }

    return {
      status: "active",
      ...this.#signIn(registration.account, requester)
    };
  }

  async login(
    body: CredentialsBody,
    requester: Requester
  ): Promise<MemberSignIn> {
    const member = await this.#members.login(
      parseCredentials(body),
      requester.address
    );

    return this.#signIn(member, requester);
  }

  admit(
    accountId: string
  ): Member {
    return this.#members.admit(accountId);
  }

  join(
    accountId: string
  ): RegistrationResult {
    return this.#members.join(accountId);
  }

  invite(
    actorId: string,
    username: string,
    role: string,
    confirm: ConfirmChange
  ): Member {
    return this.#members.invite(
      actorId,
      Username.parse(username),
      role,
      confirm
    );
  }

  invitation(
    token: string,
    verifiedEmails?: readonly string[]
  ): Invitation {
    return this.#members.invitation(token, verifiedEmails);
  }

  redeem(
    token: string,
    accountId: string,
    verifiedEmails?: readonly string[]
  ): Member {
    return this.#members.redeem(token, accountId, verifiedEmails);
  }

  signedIn(
    headers: IncomingHttpHeaders
  ): Member | null {
    const accountId = this.#sessions.accountId(headers);

    return accountId === null ? null : this.#members.member(accountId);
  }

  resolveRole(
    headers: IncomingHttpHeaders
  ): string | null {
    return this.signedIn(headers)?.role ??
      (this.guests.admitted ? GUEST_ROLE : null);
  }

  authenticate(
    request: AuthenticationRequest
  ): PeerIdentity | null {
    const { credential } = request;
    if (credential !== undefined) {
      const link = this.shareLinks.find(credential);
      if (link !== null) {
        return {
          subject: shareLinkSubject(link.id),
          role: GUEST_ROLE,
          profile: {
            username: GUEST_USERNAME,
            peerId: randomUUID(),
            avatar: null,
            via: SHARE_LINK_VIA,
            visitor: true
          } satisfies PeerProfileMetadata
        };
      }

      return this.#agentIdentity(credential);
    }
    if (asksAsGuest(request.url)) {
      return this.guests.identity(request.headers);
    }

    const member = this.signedIn(request.headers);
    if (member === null) {
      return null;
    }

    return {
      subject: member.id,
      role: member.role,
      profile: {
        username: member.username,
        peerId: member.id,
        avatar: member.avatar ?? null
      } satisfies PeerProfileMetadata
    };
  }

  watchRevocations(
    listener: (subject: string) => void
  ): () => void {
    return this.#members.events.subscribe("revoked", listener);
  }

  watchDisconnections(
    listener: (subject: string) => void
  ): () => void {
    return this.#members.events.subscribe("disconnected", listener);
  }

  watchActivity(
    listener: (activity: AccountActivity) => void
  ): () => void {
    return this.#members.events.subscribe("activity", listener);
  }

  watchProfiles(
    listener: (subject: string, profile: PeerMetadata) => void
  ): () => void {
    return this.#members.events.subscribe(
      "avatar",
      (subject, avatar) => listener(subject, {
        avatar
      })
    );
  }

  [Symbol.dispose](): void {
    this.shareLinks[Symbol.dispose]();
    this.extension.dispose();
    this.#members[Symbol.dispose]();
    this.#closed();
  }

  #agentIdentity(
    credential: string
  ): PeerIdentity | null {
    const token = this.agentTokens.find(credential);
    if (token === null) {
      return null;
    }
    const owner = this.#members.member(token.ownerId);

    if (owner === null) {
      return null;
    }

    return {
      subject: agentTokenSubject(token.id),
      role: owner.role,
      profile: {
        username: token.name,
        peerId: token.id,
        avatar: token.avatar ?? null,
        via: AGENT_TOKEN_VIA,
        ownerId: owner.id
      } satisfies PeerProfileMetadata & AgentProfile
    };
  }

  #signIn(
    member: Member,
    requester: Requester
  ): MemberSignIn {
    return {
      account: member,
      cookie: this.#sessions.open(member.id, requester.secure)
    };
  }
}
