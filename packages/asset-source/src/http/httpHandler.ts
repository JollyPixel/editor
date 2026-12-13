// Import Node.js Dependencies
import type {
  IncomingMessage,
  ServerResponse
} from "node:http";

// Import Third-party Dependencies
import { ASSET_URL_PREFIX } from "@jolly-pixel/asset";
import {
  bytesSource,
  servo
} from "@openally/servo";

// Import Internal Dependencies
import type { AssetSource } from "../AssetSource.ts";
import { AssetPathNotFoundError } from "../errors/AssetPathNotFoundError.ts";
import { AssetPathEscapeError } from "../errors/AssetPathEscapeError.ts";
import { isReservedPath } from "../paths/writableAssetPath.ts";
import { DEFAULT_CONTENT_TYPES } from "./contentTypes.ts";

// CONSTANTS
const kAssetContentSecurityPolicy =
  "default-src 'none'; style-src 'unsafe-inline'; sandbox";

export type AssetStaticHandler = (
  request: IncomingMessage,
  response: ServerResponse,
  next: () => void
) => void;

export interface AssetStaticHandlerOptions {
  source: AssetSource;
  /**
   * URL prefix the workspace is mounted under. `/assets` and `/assets/`
   * behave the same.
   * @default ASSET_URL_PREFIX
   */
  prefix?: string;
  /**
   * Extension-to-content-type entries merged over `DEFAULT_CONTENT_TYPES`.
   */
  contentTypes?: Readonly<Record<string, string>>;
}

export function createAssetStaticHandler(
  options: AssetStaticHandlerOptions
): AssetStaticHandler {
  const {
    source,
    prefix = ASSET_URL_PREFIX,
    contentTypes
  } = options;

  const table = {
    ...DEFAULT_CONTENT_TYPES,
    ...contentTypes
  };

  return servo(
    bytesSource(
      async(assetPath) => {
        try {
          return await source.read(assetPath);
        }
        catch (error) {
          if (error instanceof AssetPathNotFoundError) {
            return null;
          }

          throw error;
        }
      },
      { etag: "content" }
    ),
    {
      prefix,
      methodNotAllowed: "reject",
      dev: true,
      index: false,
      extensions: [],
      redirect: false,
      dotfiles: "allow",
      contentTypes: table,
      defaultContentTypes: false,
      ignore: (assetPath) => isReservedPath(source, assetPath),
      setHeaders: (response) => {
        response.setHeader(
          "Content-Security-Policy",
          kAssetContentSecurityPolicy
        );
      },
      onNoMatch: (_request, response) => {
        response.statusCode = 404;
        response.end();
      },
      onError: (error, _request, response) => {
        response.statusCode = error instanceof AssetPathEscapeError ? 403 : 500;
        response.end();
      }
    }
  );
}
