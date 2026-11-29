export class PreferencesStoreError extends Error {
  constructor(
    message: string,
    cause?: unknown
  ) {
    super(message, { cause });
    this.name = "PreferencesStoreError";
  }
}
