export class OxlintConfigError extends Error {
  constructor(
    reason: string
  ) {
    super(reason);
    this.name = "OxlintConfigError";
  }
}
