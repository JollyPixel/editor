// Import Third-party Dependencies
import { EnvironmentDocument } from "@jolly-pixel/asset.environment/client";
import { FakeGrants } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import { ENVIRONMENT_CAPABILITY_TABLE } from "#src/access/EnvironmentAccess.ts";
import { EnvironmentEdits } from "#src/editing/EnvironmentEdits.ts";

export function openEdits() {
  const document = new EnvironmentDocument();
  const access = new FakeGrants(ENVIRONMENT_CAPABILITY_TABLE);

  return {
    document,
    access,
    edits: new EnvironmentEdits(document, access)
  };
}
