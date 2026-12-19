// Import Third-party Dependencies
import type { RoomRights } from "@jolly-pixel/network";
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import type {
  CatalogCommand,
  CatalogMessage
} from "#src/client/index.ts";

export class FakeCatalogRoom extends FakeRoom<CatalogCommand, CatalogMessage> {
  restrict(
    rights: RoomRights
  ): void {
    this.right = "void";
    this.changeRights(rights);
  }

  requestId(
    index: number
  ): string {
    return this.sent[index].requestId;
  }
}
