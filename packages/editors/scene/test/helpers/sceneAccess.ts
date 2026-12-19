// Import Third-party Dependencies
import {
  SCENE_CAPABILITIES,
  type SceneCommandAction
} from "@jolly-pixel/asset.scene/client";
import { FakeGrants } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import {
  SCENE_CAPABILITY_TABLE,
  SceneAccess,
  type SceneCapability
} from "../../src/access/SceneAccess.ts";

export class TestSceneAccess extends SceneAccess {
  #grants: FakeGrants<SceneCommandAction, SceneCapability>;

  constructor() {
    const grants = new FakeGrants(SCENE_CAPABILITY_TABLE);
    super(grants);
    this.#grants = grants;
  }

  grant(
    ...capabilities: [SceneCapability, ...SceneCapability[]]
  ): void {
    this.#grants.grant(...capabilities);
  }

  withhold(
    ...capabilities: [SceneCapability, ...SceneCapability[]]
  ): void {
    this.#grants.grant(...SCENE_CAPABILITIES
      .map(({ name }) => name)
      .filter((name) => !capabilities.includes(name)));
  }

  viewOnly(): void {
    this.#grants.viewOnly();
  }
}

export function sceneAccess(): TestSceneAccess {
  return new TestSceneAccess();
}
