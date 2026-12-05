export interface ExternalIdentity {
  /**
   * Id of the provider that vouched for the identity, such as `"github"`.
   */
  provider: string;
  /**
   * Stable id of the person at the provider; never an email or a login.
   */
  subject: string;
  /**
   * Lowercase emails the provider reports as verified.
   */
  verifiedEmails: readonly string[];
  /**
   * Name to offer as the studio username, as the provider gives it.
   */
  suggestedUsername: string;
}

export interface LinkedAccount {
  id: string;
  username: string;
}
