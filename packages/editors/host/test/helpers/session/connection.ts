// Import Node.js Dependencies
import type { TestContext } from "node:test";

// Import Third-party Dependencies
import {
  AssetId,
  type AssetReferenceData
} from "@jolly-pixel/asset";
import { CATALOG_ROOM } from "@jolly-pixel/asset-server/client";

// Import Internal Dependencies
import { EditorLaunch } from "#src/launch/EditorLaunch.ts";
import type { AssetDocumentKind } from "#src/lease/AssetLease.ts";
import type { EditorSession } from "#src/session/EditorSession.ts";
import { SessionConnection } from "#src/session/SessionConnection.ts";
import { silentLogger } from "../logs.ts";
import {
  FakeClient,
  changedMessage,
  record,
  snapshotMessage
} from "../rooms.ts";

// CONSTANTS
export const PEER_IDENTITY = {
  username: "alice",
  peerId: "peer-alice",
  color: "#ff0000"
};
export const MAP = record("map", "voxelmap");
const kRecords = [
  MAP,
  record("grass", "pixelart"),
  record("stone", "pixelart"),
  record("sound", "audio")
];

type DependencyIds = Record<string, string[]>;

function references(
  ids: string[]
): AssetReferenceData[] {
  return kRecords
    .filter((entry) => ids.includes(entry.id))
    .map(({ id, kind }) => {
      return { id, kind };
    });
}

export async function fakeConnection(
  dependencies: DependencyIds = {}
) {
  const client = new FakeClient();
  const connecting = SessionConnection.connect({
    identity: PEER_IDENTITY,
    client
  });
  client.fakeRoom(CATALOG_ROOM).receive(snapshotMessage(
    kRecords,
    Object.fromEntries(Object.entries(dependencies).map(
      ([id, ids]) => [id, references(ids)]
    ))
  ));

  return {
    client,
    connection: await connecting
  };
}

interface OpenSessionOptions {
  target?: string;
  tag?: string | null;
  accepts?: string;
  kinds?: AssetDocumentKind<unknown>[];
  dependencies?: DependencyIds;
  settle?: () => void;
}

export async function openSession(
  context: TestContext,
  options: OpenSessionOptions = {}
) {
  const {
    target = "map",
    tag = null,
    accepts = "voxelmap",
    kinds = [],
    dependencies,
    settle
  } = options;
  const { client, connection } = await fakeConnection(dependencies);
  const opening = connection.openSession({
    launch: new EditorLaunch(new AssetId(target)).viewing(tag),
    kinds,
    accepts,
    logger: silentLogger()
  });
  settle?.();
  let session: EditorSession;
  try {
    session = await opening;
  }
  catch (cause) {
    throw new SessionOpenError(client, cause);
  }
  context.after(() => session.dispose());

  return {
    client,
    session,
    link: (...ids: string[]) => client.fakeRoom(CATALOG_ROOM).receive(
      changedMessage("map", MAP, references(ids))
    )
  };
}

export class SessionOpenError extends Error {
  readonly client: FakeClient;

  constructor(
    client: FakeClient,
    cause: unknown
  ) {
    super("The session did not open.", { cause });
    this.client = client;
  }
}
