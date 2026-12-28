export class PhysicsPackageError extends Error {
  constructor(
    message: string,
    options?: ErrorOptions
  ) {
    super(message, options);
    this.name = "PhysicsPackageError";
  }
}
