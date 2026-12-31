// Import Internal Dependencies
import { agentTokenSubject } from "../agent/AgentToken.ts";
import { shareLinkSubject } from "../share/ShareLink.ts";

export interface IssuedCredentials {
  shareLinkIds: string[];
  agentTokenIds: string[];
}

export function accountSubjects(
  accountId: string,
  issued: IssuedCredentials
): string[] {
  return [
    accountId,
    ...issued.shareLinkIds.map(shareLinkSubject),
    ...issued.agentTokenIds.map(agentTokenSubject)
  ];
}
