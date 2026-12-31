// Import Node.js Dependencies
import { randomUUID } from "node:crypto";

// Import Internal Dependencies
import type { ConfirmChange } from "../auth/ConfirmChange.ts";
import { SecretToken } from "../auth/SecretToken.ts";
import { AvatarImage } from "../avatar/AvatarImage.ts";
import type { AvatarRepository } from "../avatar/AvatarRepository.ts";
import { agentAvatarPath } from "../http/routes.ts";
import type { MemberDirectory } from "../realm/MemberDirectory.ts";
import {
  AGENT_TOKEN_DEFAULT_NAME,
  AGENT_TOKEN_NAME_MAX_LENGTH,
  agentTokenId,
  agentTokenNameSchema,
  agentTokenSubject,
  type AgentToken
} from "./AgentToken.ts";
import type {
  AgentTokenRepository,
  StoredAgentToken
} from "./AgentTokenRepository.ts";
import { AgentTokenNotFoundError } from "./errors/AgentTokenNotFoundError.ts";
import { AgentTokenRefusedError } from "./errors/AgentTokenRefusedError.ts";

export interface AgentTokenCreation {
  ownerId: string;
  /**
   * @default "Golem"
   */
  name?: string;
}

export interface CreatedAgentToken {
  token: AgentToken;
  /**
   * The credential. Only its digest is stored, so it cannot be read again.
   */
  value: string;
}

export class AgentTokens {
  #repository: AgentTokenRepository;
  #avatars: AvatarRepository;
  #members: MemberDirectory;

  constructor(
    repository: AgentTokenRepository,
    avatars: AvatarRepository,
    members: MemberDirectory
  ) {
    this.#repository = repository;
    this.#avatars = avatars;
    this.#members = members;
  }

  create(
    creation: AgentTokenCreation,
    confirm: ConfirmChange
  ): CreatedAgentToken {
    const name = agentTokenNameSchema.safeParse(
      creation.name ?? AGENT_TOKEN_DEFAULT_NAME
    );
    if (!name.success) {
      throw new AgentTokenRefusedError(
        `an agent token name has 1 to ${AGENT_TOKEN_NAME_MAX_LENGTH} characters`
      );
    }
    if (this.#members.member(creation.ownerId) === null) {
      throw new AgentTokenRefusedError("the owner is not a member");
    }
    confirm();

    const value = SecretToken.mint();
    const token: AgentToken = {
      id: randomUUID(),
      ownerId: creation.ownerId,
      name: name.data,
      createdAt: Date.now()
    };
    this.#repository.insert(token, value);
    this.#members.events.emit("activity", {
      type: "agent-token-created",
      actorId: token.ownerId,
      tokenId: token.id,
      name: token.name
    });

    return {
      token,
      value: value.value
    };
  }

  find(
    value: string
  ): AgentToken | null {
    const token = SecretToken.parse(value);
    const stored = token === null ? null : this.#repository.live(token);

    return stored === null ? null : toAgentToken(stored);
  }

  bySubject(
    subject: string
  ): AgentToken | null {
    const tokenId = agentTokenId(subject);
    const stored = tokenId === null ? null : this.#repository.byId(tokenId);

    return stored === null ? null : toAgentToken(stored);
  }

  ownedBy(
    ownerId: string
  ): AgentToken[] {
    return this.#repository.ownedBy(ownerId).map(toAgentToken);
  }

  revoke(
    ownerId: string,
    tokenId: string
  ): AgentToken {
    const token = this.#repository.revoke(tokenId, ownerId, Date.now());
    if (token === null) {
      throw new AgentTokenNotFoundError();
    }

    this.#members.events.emit("revoked", agentTokenSubject(token.id));
    this.#members.events.emit("activity", {
      type: "agent-token-revoked",
      actorId: ownerId,
      tokenId: token.id,
      name: token.name
    });

    return toAgentToken(token);
  }

  disconnect(
    ownerId: string,
    tokenId: string
  ): AgentToken {
    const token = this.#owned(ownerId, tokenId);
    this.#members.events.emit("disconnected", agentTokenSubject(token.id));

    return toAgentToken(token);
  }

  async replaceAvatar(
    ownerId: string,
    tokenId: string,
    image: Uint8Array
  ): Promise<AgentToken> {
    const avatar = await AvatarImage.encode(image);
    const token = this.#owned(ownerId, tokenId);
    this.#avatars.replace(token.id, avatar);
    const replaced = toAgentToken({
      ...token,
      avatarHash: avatar.hash
    });
    this.#members.events.emit(
      "avatar",
      agentTokenSubject(token.id),
      replaced.avatar ?? null
    );

    return replaced;
  }

  #owned(
    ownerId: string,
    tokenId: string
  ): StoredAgentToken {
    const token = this.#repository
      .ownedBy(ownerId)
      .find((owned) => owned.id === tokenId);
    if (token === undefined) {
      throw new AgentTokenNotFoundError();
    }

    return token;
  }
}

function toAgentToken(
  stored: StoredAgentToken
): AgentToken {
  const { avatarHash, ...token } = stored;

  return avatarHash === null ?
    token :
    {
      ...token,
      avatar: agentAvatarPath(token.id, avatarHash)
    };
}
