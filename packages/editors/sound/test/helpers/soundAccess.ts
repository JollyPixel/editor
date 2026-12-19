// Import Third-party Dependencies
import type { SoundCommand } from "@jolly-pixel/asset.sound/client";
import { FakeGrants } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import {
  SOUND_CAPABILITY_TABLE,
  type SoundCapability
} from "#src/access/SoundAccess.ts";

export class TestSoundAccess extends FakeGrants<
  SoundCommand["action"],
  SoundCapability
> {
  constructor() {
    super(SOUND_CAPABILITY_TABLE);
  }
}
