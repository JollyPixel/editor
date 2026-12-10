export class WelcomeDefinitionError extends Error {
  readonly welcomeId: string;
  readonly field: string;

  constructor(
    welcomeId: string,
    field: string,
    reason: string
  ) {
    super(`Welcome "${welcomeId}": ${field} ${reason}`);

    this.name = "WelcomeDefinitionError";
    this.welcomeId = welcomeId;
    this.field = field;
  }
}
