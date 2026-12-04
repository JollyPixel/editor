// CONSTANTS
const kNodeActions: Readonly<Record<string, string>> = {
  "actor-added": "node-added",
  "actor-removed": "node-removed",
  "actor-moved": "node-moved",
  "actor-renamed": "node-renamed",
  "actor-visibility": "node-visibility"
};

type StoredCommand = Record<string, unknown> & { action: string; };

export function upcastSceneCommand(
  stored: unknown
): unknown {
  if (!isStoredCommand(stored)) {
    return stored;
  }
  if (isInlineEnvironmentChange(stored)) {
    return {
      ...stored,
      environment: null
    };
  }

  const action = kNodeActions[stored.action];
  if (action === undefined) {
    return stored;
  }

  const { actors, ...rest } = stored;

  return {
    ...rest,
    action,
    ...actors === undefined ? {} : { nodes: actors }
  };
}

function isStoredCommand(
  stored: unknown
): stored is StoredCommand {
  return typeof stored === "object" &&
    stored !== null &&
    "action" in stored &&
    typeof stored.action === "string";
}

function isInlineEnvironmentChange(
  stored: StoredCommand
): boolean {
  const { environment } = stored;

  return stored.action === "environment-changed" &&
    typeof environment === "object" &&
    environment !== null &&
    !("id" in environment);
}
