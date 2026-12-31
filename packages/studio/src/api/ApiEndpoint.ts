// Import Third-party Dependencies
import type * as z from "zod";
import {
  withConfirmation,
  type ConfirmPassword
} from "@jolly-pixel/accounts";
import {
  CONFIRMATION_HEADER,
  apiFailureSchema,
  type ApiRoute
} from "@jolly-pixel/server";

// Import Internal Dependencies
import { ApiRequestError } from "./errors/ApiRequestError.ts";
import { MissingRouteParamError } from "./errors/MissingRouteParamError.ts";

// CONSTANTS
const kBinaryType = "application/octet-stream";

export interface ApiEndpointOptions {
  /**
   * Base URL of the handler, with a trailing slash.
   */
  url: string | URL;
  /**
   * @default globalThis.fetch
   */
  fetch?: typeof fetch;
  /**
   * Asks for the account's password when the server wants it again, and
   * resolves to a confirmation, or to `null` when the person declines.
   */
  confirm?: ConfirmPassword;
}

export interface ApiRequest {
  /**
   * Values of the route's `:name` segments.
   */
  params?: Readonly<Record<string, string>>;
  /**
   * Search parameters; `undefined` values are left out.
   */
  query?: Readonly<Record<string, string | number | undefined>>;
  /**
   * Sent as JSON, or as is when a `Blob`, typed by its `type` or as binary
   * data.
   */
  body?: unknown;
  keepalive?: boolean;
}

export class ApiEndpoint {
  readonly url: URL;

  #fetch: typeof fetch;
  #confirm: ConfirmPassword | undefined;

  constructor(
    options: ApiEndpointOptions
  ) {
    this.url = new URL(options.url);
    this.#fetch = options.fetch ?? globalThis.fetch.bind(globalThis);
    this.#confirm = options.confirm;
  }

  send(
    route: ApiRoute,
    request: ApiRequest = {}
  ): Promise<Response> {
    return withConfirmation(
      (confirmation) => this.#attempt(route, request, confirmation),
      this.#confirm
    );
  }

  async json<T>(
    route: ApiRoute,
    schema: z.ZodType<T>,
    request: ApiRequest = {}
  ): Promise<T> {
    const response = await this.send(route, request);

    return schema.parse(await response.json());
  }

  async #attempt(
    route: ApiRoute,
    request: ApiRequest,
    confirmation?: string
  ): Promise<Response> {
    const init = requestBody(request);
    const headers = new Headers(init.headers);
    if (confirmation !== undefined) {
      headers.set(CONFIRMATION_HEADER, confirmation);
    }
    const response = await this.#fetch(this.#urlTo(route, request), {
      method: route.method,
      keepalive: request.keepalive,
      ...init,
      headers
    });
    if (!response.ok) {
      const failure = apiFailureSchema.safeParse(
        await response.json().catch(() => null)
      );

      throw new ApiRequestError(
        response.status,
        failure.data?.message ?? response.statusText,
        failure.data?.code ?? null
      );
    }

    return response;
  }

  #urlTo(
    route: ApiRoute,
    request: ApiRequest
  ): URL {
    const path = route.path.replace(/:(\w+)/g, (_segment, name: string) => {
      const value = request.params?.[name];
      if (value === undefined) {
        throw new MissingRouteParamError(route.path, name);
      }

      return encodeURIComponent(value);
    });
    const url = new URL(path, this.url);
    for (const [name, value] of Object.entries(request.query ?? {})) {
      if (value !== undefined) {
        url.searchParams.set(name, String(value));
      }
    }

    return url;
  }
}

function requestBody(
  request: ApiRequest
): RequestInit {
  const { body } = request;
  if (body === undefined) {
    return {};
  }
  if (body instanceof Blob) {
    return {
      headers: {
        "content-type": body.type || kBinaryType
      },
      body
    };
  }

  return {
    headers: {
      "content-type": "application/json"
    },
    body: JSON.stringify(body)
  };
}
