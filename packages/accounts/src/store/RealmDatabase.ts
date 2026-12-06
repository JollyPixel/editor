// Import Internal Dependencies
import { AgentTokenRepository } from "../agent/AgentTokenRepository.ts";
import type { IssuedCredentials } from "../auth/IssuedCredentials.ts";
import { InvitationRepository } from "../invitation/InvitationRepository.ts";
import { MemberRepository } from "../realm/MemberRepository.ts";
import { ShareLinkRepository } from "../share/ShareLinkRepository.ts";
import { selectIssuedCredentials } from "./issuedCredentials.ts";
import type { SqliteDatabase } from "./SqliteDatabase.ts";

export class RealmDatabase {
  readonly id: string;
  readonly members: MemberRepository;
  readonly shareLinks: ShareLinkRepository;
  readonly invitations: InvitationRepository;
  readonly agentTokens: AgentTokenRepository;

  #db: SqliteDatabase;

  constructor(
    db: SqliteDatabase,
    id: string
  ) {
    this.#db = db;
    this.id = id;
    this.members = new MemberRepository(db, id);
    this.shareLinks = new ShareLinkRepository(db, id);
    this.invitations = new InvitationRepository(db, id);
    this.agentTokens = new AgentTokenRepository(db, id);
  }

  issuedBy(
    accountId: string
  ): IssuedCredentials {
    return selectIssuedCredentials(this.#db, accountId, this.id);
  }

  transaction<TResult>(
    body: () => TResult
  ): TResult {
    return this.#db.transaction(body);
  }
}
