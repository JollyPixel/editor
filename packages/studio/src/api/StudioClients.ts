// Import Third-party Dependencies
import type { ConfirmPassword } from "@jolly-pixel/accounts";
import { GAME_URL_PATH } from "@jolly-pixel/game";
import {
  AUDIT_URL_PATH,
  GOLEM_TOKENS_URL_PATH,
  INVITATIONS_URL_PATH,
  PREFERENCES_URL_PATH,
  PROJECT_URL_PATH,
  SHARES_URL_PATH
} from "@jolly-pixel/server";

// Import Internal Dependencies
import { AuditClient } from "../audit/AuditClient.ts";
import { AgentTokensClient } from "../golem/AgentTokensClient.ts";
import { InvitationsClient } from "../invitations/InvitationsClient.ts";
import { PreferencesClient } from "../preferences/PreferencesClient.ts";
import { ProjectArchiveClient } from "../project/ProjectArchiveClient.ts";
import { ProjectSettingsClient } from "../project/ProjectSettingsClient.ts";
import { ShareLinksClient } from "../shares/ShareLinksClient.ts";

export interface StudioClientsOptions {
  /**
   * @default globalThis.fetch
   */
  fetch?: typeof globalThis.fetch;
  /**
   * Asks for the account's password when the server wants it again, and
   * resolves to a confirmation, or to `null` when the person declines.
   */
  confirm: ConfirmPassword;
}

export class StudioClients {
  static at(
    baseUrl: string | URL,
    options: StudioClientsOptions
  ): StudioClients {
    function endpoint(path: string) {
      return {
        ...options,
        url: new URL(`.${path}`, baseUrl)
      };
    }
    const project = endpoint(PROJECT_URL_PATH);

    return new StudioClients({
      confirm: options.confirm,
      shares: new ShareLinksClient(endpoint(SHARES_URL_PATH)),
      archive: new ProjectArchiveClient(project, endpoint(GAME_URL_PATH)),
      project: new ProjectSettingsClient(project),
      audit: new AuditClient(endpoint(AUDIT_URL_PATH)),
      preferences: new PreferencesClient(endpoint(PREFERENCES_URL_PATH)),
      agentTokens: new AgentTokensClient(endpoint(GOLEM_TOKENS_URL_PATH)),
      invitations: new InvitationsClient(endpoint(INVITATIONS_URL_PATH))
    });
  }

  readonly confirm: ConfirmPassword;
  readonly shares: ShareLinksClient;
  readonly archive: ProjectArchiveClient;
  readonly project: ProjectSettingsClient;
  readonly audit: AuditClient;
  readonly preferences: PreferencesClient;
  readonly agentTokens: AgentTokensClient;
  readonly invitations: InvitationsClient;

  private constructor(
    clients: StudioClientSet
  ) {
    this.confirm = clients.confirm;
    this.shares = clients.shares;
    this.archive = clients.archive;
    this.project = clients.project;
    this.audit = clients.audit;
    this.preferences = clients.preferences;
    this.agentTokens = clients.agentTokens;
    this.invitations = clients.invitations;
  }
}

interface StudioClientSet {
  confirm: ConfirmPassword;
  shares: ShareLinksClient;
  archive: ProjectArchiveClient;
  project: ProjectSettingsClient;
  audit: AuditClient;
  preferences: PreferencesClient;
  agentTokens: AgentTokensClient;
  invitations: InvitationsClient;
}
