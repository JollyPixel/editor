// Import Third-party Dependencies
import {
  RoomGrants,
  type GrantsRoom
} from "@jolly-pixel/network/client";

// Import Internal Dependencies
import {
  SCRIPT_CAPABILITY_TABLE,
  type ScriptGrants
} from "#src/access/ScriptAccess.ts";

export function scriptGrants(
  room: GrantsRoom
): ScriptGrants {
  return new RoomGrants(room, SCRIPT_CAPABILITY_TABLE);
}
