// Import Third-party Dependencies
import type { AssetPath } from "@jolly-pixel/asset";
import {
  InvalidAssetFileError,
  type AssetBuild,
  type AssetKindHandler,
  type AssetRelay,
  type AssetRelaySchemas,
  type AssetRoomBinding
} from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import {
  TEXT_COMMAND,
  TEXT_CONTENT_TYPES,
  TEXT_KIND
} from "./text.ts";
import { ScriptText } from "../model/ScriptText.ts";
import { TextEdit } from "../model/TextEdit.ts";
import { scriptCommandProtocol } from "../network/ScriptCommand.schema.ts";
import { ScriptLive } from "../network/ScriptLive.ts";
import type { ScriptNetworkCommand } from "../network/types.ts";

// CONSTANTS
const kDecoder = new TextDecoder("utf-8", { fatal: true });
const kEncoder = new TextEncoder();

export interface TextKindRelay<TRelay extends object> {
  schemas: AssetRelaySchemas<TRelay>;
  open(binding: AssetRoomBinding<ScriptText>): AssetRelay<TRelay>;
}

export interface TextKindOptions<TRelay extends object> {
  kind: string;
  eventType: string;
  extensions: Readonly<Record<string, string>>;
  template: (path: AssetPath | undefined) => string;
  relay?: TextKindRelay<TRelay>;
  compile?: (source: string) => Promise<string>;
}

export function textAssetKind(): AssetKindHandler<ScriptText, ScriptNetworkCommand> {
  return textKindHandler({
    kind: TEXT_KIND,
    eventType: TEXT_COMMAND,
    extensions: TEXT_CONTENT_TYPES,
    template: () => ""
  });
}

export function textKindHandler<TRelay extends object = never>(
  options: TextKindOptions<TRelay>
): AssetKindHandler<ScriptText, ScriptNetworkCommand, TRelay> {
  const {
    kind,
    eventType,
    template,
    relay,
    compile
  } = options;

  return {
    kind,
    extensions: options.extensions,
    build: compile === undefined ? undefined : compiledBuild(compile),

    create(
      _assetId: string,
      path?: AssetPath
    ): ScriptText {
      return new ScriptText(template(path));
    },

    load(
      state: ScriptText,
      content: Uint8Array
    ): void {
      let text: string;
      try {
        text = kDecoder.decode(content);
      }
      catch (cause) {
        throw new InvalidAssetFileError(
          kind,
          "content is not UTF-8 text",
          { cause }
        );
      }

      state.load(text);
    },

    clear(
      state: ScriptText
    ): void {
      state.replace("");
    },

    serialize(
      state: ScriptText
    ): Promise<Uint8Array> {
      return Promise.resolve(kEncoder.encode(state.file));
    },

    commands: {
      eventType,
      protocol: scriptCommandProtocol,
      relay: relay?.schemas,

      apply(state, command) {
        try {
          state.edit(new TextEdit(command.changes));
        }
        catch (error) {
          console.error("Text edit skipped", error);
        }
      },

      live(binding) {
        return new ScriptLive(binding, {
          relay: relay?.open(binding)
        });
      }
    }
  };
}

function compiledBuild(
  compile: (source: string) => Promise<string>
): AssetBuild<ScriptText> {
  return {
    type: "text/javascript",
    async build(state) {
      return kEncoder.encode(await compile(state.text));
    }
  };
}
