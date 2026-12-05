export interface RegisterOptions {
  /**
   * The server's master password, as typed.
   */
  masterPassword?: string;
  /**
   * Token of an invitation link, which makes the new account a member with
   * the invitation's role, even in a project that takes members on
   * invitation only.
   */
  invitation?: string;
}
