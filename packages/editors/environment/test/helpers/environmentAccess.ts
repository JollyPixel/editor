// Import Third-party Dependencies
import type { EnvironmentCommand } from "@jolly-pixel/asset.environment/client";
import { FakeGrants } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import {
  ENVIRONMENT_CAPABILITY_TABLE,
  type EnvironmentCapability
} from "../../src/access/EnvironmentAccess.ts";

export class TestEnvironmentAccess extends FakeGrants<
  EnvironmentCommand["action"],
  EnvironmentCapability
> {
  constructor() {
    super(ENVIRONMENT_CAPABILITY_TABLE);
  }
}
