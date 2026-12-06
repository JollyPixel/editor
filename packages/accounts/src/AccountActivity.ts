export type AccountActivity =
  | {
    type: "registered" | "joined";
    actorId: string;
    accountId: string;
    username: string;
    pending: boolean;
  }
  | {
    type: "approved" | "invited";
    actorId: string;
    accountId: string;
    username: string;
    role: string;
  }
  | {
    type: "denied" | "owner-transferred" | "removed" | "deleted";
    actorId: string;
    accountId: string;
    username: string;
  }
  | {
    type: "role-changed";
    actorId: string;
    accountId: string;
    username: string;
    from: string;
    to: string;
  }
  | {
    type: "share-link-created" | "share-link-revoked";
    actorId: string;
    linkId: string;
    assetId: string;
  }
  | {
    type: "invitation-created" | "invitation-revoked";
    actorId: string;
    invitationId: string;
    role: string;
  }
  | {
    type: "agent-token-created" | "agent-token-revoked";
    actorId: string;
    tokenId: string;
    name: string;
  };
