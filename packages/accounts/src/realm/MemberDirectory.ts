// Import Third-party Dependencies
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import type { AccountActivity } from "../AccountActivity.ts";
import type {
  AccountDirectory,
  Credentials
} from "../AccountDirectory.ts";
import {
  ADMIN_ROLE,
  type AccessRequest,
  type Account,
  type Member
} from "../account/Account.ts";
import type { AccountEntity } from "../account/AccountEntity.ts";
import type { Username } from "../account/Username.ts";
import { AccountChangeRefusedError } from "../account/errors/AccountChangeRefusedError.ts";
import type { AccountRoles } from "../auth/AccountRoles.ts";
import type { ConfirmChange } from "../auth/ConfirmChange.ts";
import { accountSubjects } from "../auth/IssuedCredentials.ts";
import { SecretToken } from "../auth/SecretToken.ts";
import type { Invitation } from "../invitation/Invitation.ts";
import { InvitationNotFoundError } from "../invitation/errors/InvitationNotFoundError.ts";
import { InvitationRefusedError } from "../invitation/errors/InvitationRefusedError.ts";
import { AccessRequestsFullError } from "../registration/errors/AccessRequestsFullError.ts";
import { AccountPendingError } from "../registration/errors/AccountPendingError.ts";
import type { RegisterOptions } from "../registration/RegisterOptions.ts";
import type { RegistrationResult } from "../registration/RegistrationResult.ts";
import type { RealmDatabase } from "../store/RealmDatabase.ts";
import { Enrollment } from "./Enrollment.ts";
import type { JoinMode } from "./JoinMode.ts";
import { Membership } from "./Membership.ts";
import { InvitationRequiredError } from "./errors/InvitationRequiredError.ts";
import { MembershipRequiredError } from "./errors/MembershipRequiredError.ts";

// CONSTANTS
const kDefaultMaxRequests = 20;

export interface Registration extends Credentials {
  options: RegisterOptions;
}

export interface MemberDirectoryOptions {
  realmId: string;
  accounts: AccountDirectory;
  roles: AccountRoles;
  join?: JoinMode;
  maxRequests?: number;
}

export type MemberRegistration =
  | {
    status: "active";
    account: Member;
  }
  | {
    status: "pending";
    accountId: string;
  };

export type RealmEventMap = {
  changed: () => void;
  revoked: (subject: string) => void;
  disconnected: (subject: string) => void;
  avatar: (subject: string, avatar: string | null) => void;
  activity: (activity: AccountActivity) => void;
};

export type RealmEvents = Emitter<RealmEventMap>;

interface ExistingMember {
  account: AccountEntity;
  membership: Membership;
}

interface InvitedMembership {
  membership: Membership;
  invitation: Invitation;
}

export class MemberDirectory implements Iterable<Member>, Disposable {
  readonly realmId: string;
  readonly events: RealmEvents = new Emitter<RealmEventMap>();

  #accounts: AccountDirectory;
  #store: RealmDatabase;
  #roles: AccountRoles;
  #join: JoinMode;
  #maxRequests: number;
  #unsubscribe: (() => void)[];

  constructor(
    options: MemberDirectoryOptions
  ) {
    this.realmId = options.realmId;
    this.#accounts = options.accounts;
    this.#store = options.accounts.database.realm(options.realmId);
    this.#roles = options.roles;
    this.#join = options.join ?? "request";
    this.#maxRequests = options.maxRequests ?? kDefaultMaxRequests;
    this.#unsubscribe = [
      this.#accounts.subscribe("changed", () => this.events.emit("changed")),
      this.#accounts.subscribe(
        "revoked",
        (subject) => this.events.emit("revoked", subject)
      ),
      this.#accounts.subscribe("profile", (account) => {
        if (this.member(account.id) !== null) {
          this.events.emit("avatar", account.id, account.avatar ?? null);
        }
      })
    ];
  }

  get roles(): AccountRoles {
    return this.#roles;
  }

  get joinMode(): JoinMode {
    return this.#join;
  }

  replaceRoles(
    roles: AccountRoles,
    renamed: ReadonlyMap<string, string> = new Map()
  ): void {
    for (const [from, to] of renamed) {
      if (roles.has(from) || !roles.has(to)) {
        throw new AccountChangeRefusedError(
          `the "${from}" role cannot be renamed to "${to}"`
        );
      }
    }
    const moved = this.#store.transaction(
      () => [...renamed].flatMap(([from, to]) => this.#store.members.renameRole(from, to))
    );
    this.#roles = roles;
    this.events.emit("changed");
    for (const accountId of moved) {
      this.#revokeRole(accountId);
    }
  }

  replaceJoin(
    join: JoinMode
  ): void {
    this.#join = join;
  }

  async register(
    registration: Registration,
    address: string
  ): Promise<MemberRegistration> {
    const { username, password, options } = registration;
    const token = options.invitation;

    await this.#accounts.admitRegistration(options.masterPassword, address);
    if (this.#accounts.claimed) {
      if (token === undefined) {
        this.#assertJoinable();
      }
      else {
        this.invitation(token);
      }
    }
    const hash = await this.#accounts.hash(password);
    const { enrollment, invitation } = this.#store.transaction(() => {
      const inserted = this.#accounts.insert(username, hash);
      if (inserted.owner || token === undefined) {
        return {
          enrollment: new Enrollment(
            inserted,
            inserted.owner ? null : this.#enroll(inserted.id)
          ),
          invitation: null
        };
      }
      const invited = this.#enrollInvited(inserted.id, null, token, []);

      return {
        enrollment: new Enrollment(inserted, invited.membership),
        invitation: invited.invitation
      };
    });
    const { account } = enrollment;
    this.events.emit("changed");
    this.#record({
      type: "registered",
      actorId: account.id,
      accountId: account.id,
      username: account.username,
      pending: enrollment.pending
    });
    if (invitation !== null) {
      this.#recordInvited(invitation, account);
    }

    return enrollment.pending ?
      {
        status: "pending",
        accountId: account.id
      } :
      {
        status: "active",
        account: this.#toMember(enrollment)
      };
  }

  invitation(
    token: string,
    verifiedEmails: readonly string[] = []
  ): Invitation {
    const parsed = SecretToken.parse(token);
    const invitation = parsed === null ?
      null :
      this.#store.invitations.byToken(parsed, Date.now());
    if (invitation === null || !this.isAdmin(invitation.createdBy)) {
      throw new InvitationNotFoundError();
    }
    if (
      invitation.email !== null &&
      !verifiedEmails.some((email) => email.toLowerCase() === invitation.email)
    ) {
      throw new InvitationRefusedError(
        "the invitation is for another email address"
      );
    }
    if (!this.#roles.has(invitation.role)) {
      throw new InvitationRefusedError(
        `the invited role "${invitation.role}" is no longer a role of the project`
      );
    }

    return invitation;
  }

  redeem(
    token: string,
    accountId: string,
    verifiedEmails: readonly string[] = []
  ): Member {
    const { enrollment, invitation } = this.#store.transaction(() => {
      const redeeming = this.#enrollment(accountId);
      if (redeeming.admitted) {
        return {
          enrollment: redeeming,
          invitation: null
        };
      }
      const invited = this.#enrollInvited(
        accountId,
        redeeming.membership,
        token,
        verifiedEmails
      );

      return {
        enrollment: new Enrollment(redeeming.account, invited.membership),
        invitation: invited.invitation
      };
    });
    if (invitation !== null) {
      this.events.emit("changed");
      this.#recordInvited(invitation, enrollment.account);
    }

    return this.#toMember(enrollment);
  }

  async login(
    credentials: Credentials,
    address: string
  ): Promise<Member> {
    const account = await this.#accounts.login(credentials, address);

    return this.admit(account.id);
  }

  admit(
    accountId: string
  ): Member {
    const enrollment = this.#store.members.byId(accountId);
    if (enrollment?.admitted) {
      return this.#toMember(enrollment);
    }

    throw enrollment?.pending ?
      new AccountPendingError() :
      new MembershipRequiredError();
  }

  join(
    accountId: string
  ): RegistrationResult {
    const { enrollment, joined } = this.#store.transaction(() => {
      const joining = this.#enrollment(accountId);
      if (joining.account.owner || joining.membership !== null) {
        return {
          enrollment: joining,
          joined: false
        };
      }

      return {
        enrollment: new Enrollment(joining.account, this.#enroll(accountId)),
        joined: true
      };
    });
    const { account } = enrollment;
    if (joined) {
      this.#changed({
        type: "joined",
        actorId: account.id,
        accountId: account.id,
        username: account.username,
        pending: enrollment.pending
      });
    }

    return enrollment.pending ?
      { status: "pending" } :
      {
        status: "active",
        account: this.#toMember(enrollment)
      };
  }

  member(
    accountId: string
  ): Member | null {
    const enrollment = this.#store.members.byId(accountId);

    return enrollment?.admitted ? this.#toMember(enrollment) : null;
  }

  isAdmin(
    accountId: string
  ): boolean {
    return this.member(accountId)?.role === ADMIN_ROLE;
  }

  holders(
    role: string
  ): string[] {
    return this.#store.members.holders(role);
  }

  revokeHolders(
    role: string
  ): void {
    for (const accountId of this.holders(role)) {
      this.#revokeRole(accountId);
    }
  }

  assignRole(
    actorId: string,
    username: Username,
    role: string,
    confirm: ConfirmChange
  ): Member {
    const { account, membership, from } = this.#store.transaction(() => {
      this.#assertAdmin(actorId);
      this.#assertDeclared(role);
      const target = this.#existingMember(username);
      const changed = target.membership.withRole(role);
      confirm();
      this.#store.members.save(changed);

      return {
        account: target.account,
        membership: changed,
        from: target.membership.role
      };
    });
    this.#changed({
      type: "role-changed",
      actorId,
      accountId: account.id,
      username: account.username,
      from,
      to: role
    });
    this.#revokeRole(account.id);

    return this.#toMember(new Enrollment(account, membership));
  }

  approve(
    actorId: string,
    username: Username,
    role: string,
    confirm: ConfirmChange
  ): Member {
    const { account, membership } = this.#store.transaction(() => {
      this.#assertAdmin(actorId);
      this.#assertDeclared(role);
      const request = this.#existingRequest(username);
      const approved = request.membership.approved(role);
      confirm();
      this.#store.members.save(approved);

      return {
        account: request.account,
        membership: approved
      };
    });
    this.#changed({
      type: "approved",
      actorId,
      accountId: account.id,
      username: account.username,
      role
    });

    return this.#toMember(new Enrollment(account, membership));
  }

  deny(
    actorId: string,
    username: Username
  ): void {
    const { account } = this.#store.transaction(() => {
      this.#assertAdmin(actorId);
      const request = this.#existingRequest(username);
      this.#store.members.delete(request.account.id);

      return request;
    });
    this.#changed({
      type: "denied",
      actorId,
      accountId: account.id,
      username: account.username
    });
  }

  remove(
    actorId: string,
    username: Username
  ): Account {
    const { account, subjects } = this.#store.transaction(() => {
      this.#assertAdmin(actorId);
      const target = this.#existingMember(username).account;
      const issued = this.#store.issuedBy(target.id);
      this.#store.members.delete(target.id);
      this.#store.shareLinks.deleteCreatedBy(target.id);
      this.#store.agentTokens.revokeOwnedBy(target.id, Date.now());

      return {
        account: target,
        subjects: accountSubjects(target.id, issued)
      };
    });
    this.#changed({
      type: "removed",
      actorId,
      accountId: account.id,
      username: account.username
    });
    for (const subject of subjects) {
      this.events.emit("revoked", subject);
    }

    return this.#accounts.toAccount(account);
  }

  invite(
    actorId: string,
    username: Username,
    role: string,
    confirm: ConfirmChange
  ): Member {
    const { account, membership } = this.#store.transaction(() => {
      this.#assertAdmin(actorId);
      this.#assertDeclared(role);
      const target = this.#store.members.named(username);
      if (target === null) {
        throw new AccountChangeRefusedError(
          `no account is named "${username.value}"`
        );
      }
      target.account.assertNotOwner();
      if (target.membership !== null && !target.membership.pending) {
        throw new AccountChangeRefusedError(
          `"${username.value}" is already a member`
        );
      }
      const invited = target.membership === null ?
        Membership.active(this.realmId, target.account.id, role) :
        target.membership.approved(role);
      confirm();
      this.#store.members.save(invited);

      return {
        account: target.account,
        membership: invited
      };
    });
    this.#changed({
      type: "invited",
      actorId,
      accountId: account.id,
      username: account.username,
      role
    });

    return this.#toMember(new Enrollment(account, membership));
  }

  deleteAccount(
    actorId: string,
    username: Username,
    confirm: ConfirmChange
  ): Account {
    const account = this.#accounts.deleteAccount(actorId, username, confirm);
    this.#record({
      type: "deleted",
      actorId,
      accountId: account.id,
      username: account.username
    });

    return this.#accounts.toAccount(account);
  }

  transferOwnership(
    actorId: string,
    username: Username,
    confirm: ConfirmChange
  ): Account {
    if (this.#store.members.byId(actorId)?.account.owner === true) {
      this.#existingMember(username);
    }
    const owner = this.#accounts.transferOwnership(actorId, username, confirm);
    this.#record({
      type: "owner-transferred",
      actorId,
      accountId: owner.id,
      username: owner.username
    });

    return this.#accounts.toAccount(owner);
  }

  * [Symbol.iterator](): IterableIterator<Member> {
    for (const enrollment of this.#store.members.admitted()) {
      yield this.#toMember(enrollment);
    }
  }

  * requests(): IterableIterator<AccessRequest> {
    for (const { account } of this.#store.members.requests()) {
      yield {
        id: account.id,
        username: account.username
      };
    }
  }

  [Symbol.dispose](): void {
    for (const unsubscribe of this.#unsubscribe) {
      unsubscribe();
    }
  }

  #enroll(
    accountId: string
  ): Membership {
    this.#assertJoinable();
    const membership = this.#join === "open" ?
      Membership.active(this.realmId, accountId, this.#roles.defaultRole) :
      Membership.request(this.realmId, accountId, this.#roles.defaultRole);
    this.#store.members.save(membership);

    return membership;
  }

  #enrollInvited(
    accountId: string,
    existing: Membership | null,
    token: string,
    verifiedEmails: readonly string[]
  ): InvitedMembership {
    const invitation = this.invitation(token, verifiedEmails);
    this.#store.invitations.delete(invitation.id);
    const membership = existing === null ?
      Membership.active(this.realmId, accountId, invitation.role) :
      existing.approved(invitation.role);
    this.#store.members.save(membership);

    return {
      membership,
      invitation
    };
  }

  #recordInvited(
    invitation: Invitation,
    account: AccountEntity
  ): void {
    this.#record({
      type: "invited",
      actorId: invitation.createdBy,
      accountId: account.id,
      username: account.username,
      role: invitation.role
    });
  }

  #assertJoinable(): void {
    if (this.#join === "invite") {
      throw new InvitationRequiredError();
    }
    if (
      this.#join === "request" &&
      this.#store.members.pendingSize() >= this.#maxRequests
    ) {
      throw new AccessRequestsFullError(this.#maxRequests);
    }
  }

  #revokeRole(
    accountId: string
  ): void {
    for (const subject of accountSubjects(accountId, this.#store.issuedBy(accountId))) {
      this.events.emit("revoked", subject);
    }
  }

  #record(
    activity: AccountActivity
  ): void {
    this.events.emit("activity", activity);
  }

  #changed(
    activity: AccountActivity
  ): void {
    this.events.emit("changed");
    this.#record(activity);
  }

  #assertAdmin(
    actorId: string
  ): void {
    if (!this.isAdmin(actorId)) {
      throw new AccountChangeRefusedError("only an admin manages accounts");
    }
  }

  #assertDeclared(
    role: string
  ): void {
    if (!this.#roles.has(role)) {
      throw new AccountChangeRefusedError(`"${role}" is not a role`);
    }
  }

  #enrollment(
    accountId: string
  ): Enrollment {
    const enrollment = this.#store.members.byId(accountId);
    if (enrollment === null) {
      throw new AccountChangeRefusedError(
        `no account has the id "${accountId}"`
      );
    }

    return enrollment;
  }

  #existingMember(
    username: Username
  ): ExistingMember {
    const enrollment = this.#store.members.named(username);
    enrollment?.account.assertNotOwner();
    if (
      enrollment === null ||
      enrollment.membership === null ||
      enrollment.membership.pending
    ) {
      throw new AccountChangeRefusedError(
        `no member is named "${username.value}"`
      );
    }

    return {
      account: enrollment.account,
      membership: enrollment.membership
    };
  }

  #existingRequest(
    username: Username
  ): ExistingMember {
    const enrollment = this.#store.members.named(username);
    if (
      enrollment === null ||
      enrollment.membership === null ||
      !enrollment.membership.pending
    ) {
      throw new AccountChangeRefusedError(
        `no access request is named "${username.value}"`
      );
    }

    return {
      account: enrollment.account,
      membership: enrollment.membership
    };
  }

  #toMember(
    enrollment: Enrollment
  ): Member {
    const { account, membership } = enrollment;

    return {
      ...this.#accounts.toAccount(account),
      role: account.owner || membership === null ?
        ADMIN_ROLE :
        this.#roles.effective(membership.role)
    };
  }
}
