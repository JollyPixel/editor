// Import Third-party Dependencies
import {
  Extension,
  type ClientHandle,
  type MessageProtocols,
  type RoomBroadcast,
  type RoomContext,
  type RoomPeer
} from "@jolly-pixel/network";

// Import Internal Dependencies
import { ADMIN_ROLE } from "../account/Account.ts";
import type { ConfirmChange } from "../auth/ConfirmChange.ts";
import type { PasswordConfirmations } from "../auth/PasswordConfirmations.ts";
import type { MemberDirectory } from "../realm/MemberDirectory.ts";
import { Username } from "../account/Username.ts";
import { AccountChangeRefusedError } from "../account/errors/AccountChangeRefusedError.ts";
import { AccountsError } from "../account/errors/AccountsError.ts";
import {
  ACCOUNTS_APPLIED,
  ACCOUNTS_APPROVE,
  ACCOUNTS_ASSIGN_ROLE,
  ACCOUNTS_DELETE,
  ACCOUNTS_DENY,
  ACCOUNTS_INVITE,
  ACCOUNTS_REJECTED,
  ACCOUNTS_REMOVE,
  ACCOUNTS_ROOM,
  ACCOUNTS_ROSTER,
  ACCOUNTS_TRANSFER_OWNERSHIP,
  type AccountsCommand,
  type AccountsMessage,
  type AccountsRosterMessage
} from "./protocol.ts";
import { accountsProtocols } from "./protocol.schema.ts";

export class AccountsExtension extends Extension<AccountsCommand> {
  readonly id = ACCOUNTS_ROOM;
  readonly name = ACCOUNTS_ROOM;
  readonly protocols: MessageProtocols = accountsProtocols;

  #directory: MemberDirectory;
  #confirmations: PasswordConfirmations;
  #members = new Map<string, string>();
  #room: RoomBroadcast | null = null;

  constructor(
    directory: MemberDirectory,
    confirmations: PasswordConfirmations
  ) {
    super();
    this.#directory = directory;
    this.#confirmations = confirmations;
    this.#directory.events.on("changed", this.#broadcastRoster);
  }

  override onClientConnect(
    _client: ClientHandle,
    peer: RoomPeer,
    context: RoomContext
  ): void {
    this.#room = context.room;
    this.#members.set(
      peer.clientId,
      context.identity.subject
    );
    this.#broadcastRoster();
  }

  override onClientDisconnect(
    clientId: string
  ): void {
    this.#members.delete(clientId);
    if (this.#members.size === 0) {
      this.#room = null;
    }
    this.#broadcastRoster();
  }

  override onMessage(
    clientId: string,
    command: AccountsCommand,
    context: RoomContext
  ): void {
    context.room.sendTo(
      clientId,
      this.#reply(command, context)
    );
  }

  override dispose(): void {
    this.#directory.events.off("changed", this.#broadcastRoster);
    this.#members.clear();
    this.#room = null;
  }

  #reply(
    command: AccountsCommand,
    context: RoomContext
  ): AccountsMessage {
    try {
      this.#apply(
        command,
        context.identity.subject
      );

      return {
        type: ACCOUNTS_APPLIED,
        requestId: command.requestId
      };
    }
    catch (error) {
      if (error instanceof AccountsError) {
        return {
          type: ACCOUNTS_REJECTED,
          requestId: command.requestId,
          reason: error.message,
          code: error.code
        };
      }
      if (error instanceof AccountChangeRefusedError) {
        return {
          type: ACCOUNTS_REJECTED,
          requestId: command.requestId,
          reason: error.message
        };
      }

      throw error;
    }
  }

  #apply(
    command: AccountsCommand,
    actorId: string
  ): void {
    const username = Username.parse(command.username);
    switch (command.type) {
      case ACCOUNTS_ASSIGN_ROLE:
        this.#directory.assignRole(
          actorId,
          username,
          command.role,
          this.#confirm(actorId, command.confirmation)
        );
        break;
      case ACCOUNTS_APPROVE:
        this.#directory.approve(
          actorId,
          username,
          command.role,
          this.#confirm(actorId, command.confirmation)
        );
        break;
      case ACCOUNTS_DENY:
        this.#directory.deny(
          actorId,
          username
        );
        break;
      case ACCOUNTS_REMOVE:
        this.#directory.remove(
          actorId,
          username
        );
        break;
      case ACCOUNTS_INVITE:
        this.#directory.invite(
          actorId,
          username,
          command.role,
          this.#confirm(actorId, command.confirmation)
        );
        break;
      case ACCOUNTS_DELETE:
        this.#directory.deleteAccount(
          actorId,
          username,
          this.#confirm(actorId, command.confirmation)
        );
        break;
      case ACCOUNTS_TRANSFER_OWNERSHIP:
        this.#directory.transferOwnership(
          actorId,
          username,
          this.#confirm(actorId, command.confirmation)
        );
        break;
    }
  }

  #confirm(
    actorId: string,
    confirmation: string | undefined
  ): ConfirmChange {
    return () => this.#confirmations.redeem(actorId, confirmation);
  }

  readonly #broadcastRoster = (): void => {
    const room = this.#room;
    if (room === null) {
      return;
    }

    const online = new Set(this.#members.values());
    const accounts = Array.from(this.#directory, (account) => {
      return {
        ...account,
        online: online.has(account.id)
      };
    });
    const admins = new Set(accounts
      .filter((account) => account.role === ADMIN_ROLE)
      .map((account) => account.id));
    const forMembers: AccountsRosterMessage = {
      type: ACCOUNTS_ROSTER,
      roles: [...this.#directory.roles],
      accounts,
      requests: []
    };
    const forAdmins: AccountsRosterMessage = {
      ...forMembers,
      requests: [...this.#directory.requests()]
    };
    for (const [clientId, accountId] of this.#members) {
      room.sendTo(clientId, admins.has(accountId) ? forAdmins : forMembers);
    }
  };
}
