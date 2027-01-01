// Import Third-party Dependencies
import { UnknownAssetError } from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import { GameBuildError } from "../errors/GameBuildError.ts";
import { GameExportError } from "../errors/GameExportError.ts";
import { NoStartSceneError } from "../errors/NoStartSceneError.ts";
import { PhysicsPackageError } from "../errors/PhysicsPackageError.ts";

export type GameFailureCode =
  | "not-found"
  | "build-failed"
  | "not-exportable";

export type GameFailure = readonly [
  type: new (...args: never[]) => Error,
  status: number,
  code: GameFailureCode
];

// CONSTANTS
export const GAME_FAILURES: readonly GameFailure[] = [
  [UnknownAssetError, 404, "not-found"],
  [NoStartSceneError, 404, "not-found"],
  [PhysicsPackageError, 404, "not-found"],
  [GameBuildError, 422, "build-failed"],
  [GameExportError, 409, "not-exportable"]
];
