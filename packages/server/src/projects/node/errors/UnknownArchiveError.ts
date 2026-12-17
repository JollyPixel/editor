export class UnknownArchiveError extends Error {
  constructor(
    id: string
  ) {
    super(`no archived project has the id "${id}"`);
    this.name = "UnknownArchiveError";
  }
}
