export class ProjectUnavailableError extends Error {
  readonly notice: string;

  constructor(
    slug: string,
    cause: unknown
  ) {
    super(
      `the project "${slug}" cannot open: ${
        cause instanceof Error ? cause.message : String(cause)
      }`,
      { cause }
    );
    this.name = "ProjectUnavailableError";
    this.notice = `the project "${slug}" cannot open: the server log says why`;
  }
}
