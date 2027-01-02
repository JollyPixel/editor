// Import Node.js Dependencies
import type { TestContext } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { ScriptDocument } from "@jolly-pixel/asset.script/client";
import {
  RoomGrants,
  type Right
} from "@jolly-pixel/network/client";
import {
  FakeNetwork,
  FakeRoom
} from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import { SCRIPT_CAPABILITY_TABLE } from "#src/access/ScriptAccess.ts";
import { ScriptCollaboration } from "#src/collaboration/ScriptCollaboration.ts";
import "#src/panes/code/ScriptCode.ts";
import type { ScriptLanguage } from "#src/syntax/highlight.ts";
import { FakePendingChanges } from "./pendingChanges.ts";

export interface MountCodeOptions {
  right?: Right;
  language?: ScriptLanguage;
}

export async function mountCode(
  context: TestContext,
  source: string,
  options: MountCodeOptions = {}
) {
  const { right = "write", language = "plaintext" } = options;
  const script = new ScriptDocument();
  script.load(source);
  const room = new FakeRoom({ right });
  const network = new FakeNetwork();
  const [collaboration, bob] = ["A", "B"].map((clientId) => new ScriptCollaboration({
    room: network.connect(clientId),
    document: script,
    pendingChanges: new FakePendingChanges()
  }));
  const code = document.createElement("jolly-script-code");
  document.body.append(code);
  context.after(() => code.remove());
  await code.updateComplete;
  code.attach({
    document: script,
    collaboration,
    language,
    access: new RoomGrants(room, SCRIPT_CAPABILITY_TABLE)
  });
  await code.updateComplete;

  const textarea = code.renderRoot.querySelector("textarea");
  const scroller = code.renderRoot.querySelector<HTMLElement>(".scroller");
  assert.ok(textarea && scroller);

  return {
    bob,
    code,
    room,
    script,
    scroller,
    textarea,
    drawn: async(selector: string) => {
      await new Promise(requestAnimationFrame);
      await code.updateComplete;

      return Array.from(
        code.renderRoot.querySelectorAll<HTMLElement>(selector),
        ({ style, textContent }) => [style.top, style.left, style.width || textContent]
      );
    }
  };
}
