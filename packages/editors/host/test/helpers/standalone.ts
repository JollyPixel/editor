// Import Node.js Dependencies
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import { BINARY_KIND } from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import { EDITOR_STATE_ATTRIBUTE } from "#src/shell/EditorState.ts";
import type {
  EditorContext,
  EditorHandle,
  PageEditorDefinition
} from "#src/contract/EditorDefinition.ts";
import {
  mountStandalone,
  type MountStandaloneOptions,
  type StandaloneMount
} from "#src/boot/mountStandalone.ts";
import { DEBUG_HANDLE } from "#src/boot/StandaloneEditor.ts";
import { EditorLaunch } from "#src/launch/EditorLaunch.ts";
import type { LaunchSource } from "#src/launch/sources/LaunchSource.ts";
import { OfflineServer } from "#src/offline/server/OfflineServer.ts";
import type { StandaloneConnection } from "#src/connection/StandaloneConnection.ts";
import type { ShellChannel } from "#src/shell/ShellChannel.ts";
import { silentLogger } from "./logs.ts";

// CONSTANTS
export const ASSET_ID = "debug-target";
export const OTHER_ASSET_ID = "other-target";

export type HandleParts = (
  context: EditorContext
) => Partial<EditorHandle>;

export function editorState(): string | null {
  return document.documentElement.getAttribute(EDITOR_STATE_ATTRIBUTE);
}

export async function untilReady(): Promise<void> {
  do {
    await setImmediate();
  } while (editorState() !== "ready");
}

export function launching(
  target: string,
  shell: ShellChannel | null = null
): LaunchSource[] {
  return [
    {
      read: () => Promise.resolve(EditorLaunch.fromTarget(target, shell))
    }
  ];
}

export class StandalonePage {
  static async open(
    context: TestContext
  ): Promise<StandalonePage> {
    const page = new StandalonePage(await OfflineServer.open({
      handlers: [],
      seed: Object.fromEntries([ASSET_ID, OTHER_ASSET_ID].map((id) => [
        `notes/${id}.bin`,
        {
          id,
          kind: BINARY_KIND,
          content: () => new Uint8Array([1])
        }
      ]))
    }));
    context.after(() => page.#close());

    return page;
  }

  readonly contexts: EditorContext[] = [];
  readonly disposed: string[] = [];
  connections = 0;
  destroyed = 0;
  readonly #server: OfflineServer;
  readonly #mounts: StandaloneMount<EditorHandle>[] = [];

  constructor(
    server: OfflineServer
  ) {
    this.#server = server;
  }

  readonly connect = (): StandaloneConnection => {
    this.connections++;
    const connection = this.#server.connect();
    const { client } = connection;

    return {
      ...connection,
      client: {
        room: (name) => client.room(name),
        destroy: () => {
          this.destroyed++;
          client.destroy();
        }
      }
    };
  };

  definition(
    parts: HandleParts = () => {
      return {};
    }
  ): PageEditorDefinition<EditorHandle> {
    return {
      accepts: BINARY_KIND,
      identity: { title: "never prompted" },
      kinds: [],
      mount: async(context) => {
        this.contexts.push(context);
        const { session } = context;

        return {
          ready: Promise.resolve(),
          session,
          runtime: null,
          dispose: () => {
            this.disposed.push(session.target.record.id);
          },
          ...parts(context)
        };
      }
    };
  }

  async mount(
    options: MountStandaloneOptions = {},
    parts?: HandleParts
  ): Promise<StandaloneMount<EditorHandle>> {
    const editor = await mountStandalone(this.definition(parts), {
      sources: launching(ASSET_ID),
      connect: this.connect,
      logger: silentLogger(),
      ...options
    });
    this.own(editor);

    return editor;
  }

  own(
    editor: StandaloneMount<EditorHandle>
  ): void {
    this.#mounts.push(editor);
  }

  async #close(): Promise<void> {
    for (const editor of this.#mounts) {
      editor.dispose();
    }
    await this.#server.close();
    resetStandalonePage();
  }
}

export function resetStandalonePage(): void {
  document.documentElement.removeAttribute(EDITOR_STATE_ATTRIBUTE);
  Reflect.deleteProperty(globalThis, DEBUG_HANDLE);
  Reflect.deleteProperty(globalThis, "hostTestHandle");
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  for (const element of document.querySelectorAll(
    "jolly-console, jolly-editor-loading-bar"
  )) {
    element.remove();
  }
}
