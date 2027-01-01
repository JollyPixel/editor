export class NoStartSceneError extends Error {
  constructor() {
    super("the project has no default scene to play");
    this.name = "NoStartSceneError";
  }
}
