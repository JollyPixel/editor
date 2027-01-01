// Import Node.js Dependencies
import path from "node:path";

// Import Third-party Dependencies
import * as z from "zod";

// Import Internal Dependencies
import { TRUSTED_SIGN_IN_SECRET_MIN_LENGTH } from "../../accounts/api.ts";
import {
  DEFAULT_LOG_LEVEL,
  LOG_LEVELS,
  ServerLog,
  type ServerLogSettings
} from "../../logging/node/ServerLog.ts";
import { ProjectHosting } from "../../projects/node/ProjectHosting.ts";
import {
  S3ProjectStorage,
  type S3ProjectStorageOptions
} from "../../storage/node/S3ProjectStorage.ts";
import type { TrustProxy } from "./ServerApi.ts";

// CONSTANTS
export const DEFAULT_PORT = 3000;
export const DEFAULT_HOST = "127.0.0.1";
export const DEFAULT_PROJECT_DIR = "project";
export const PROJECT_ROOT_ENV = "JOLLY_PROJECT";
export const PROJECTS_FOLDER_ENV = "JOLLY_PROJECTS";
export const MASTER_PASSWORD_ENV = "JOLLY_MASTER_PASSWORD";
export const TRUSTED_SIGN_IN_SECRET_ENV = "JOLLY_TRUSTED_SIGN_IN_SECRET";
const kCommaList = z.string().transform(
  (value) => value
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item !== "")
);
const kBoolean = z.enum(["true", "false"]).transform(
  (value) => value === "true"
);
const kJsonObject = z.string()
  .transform((value, context) => {
    try {
      return JSON.parse(value) as unknown;
    }
    catch {
      context.addIssue({
        code: "custom",
        message: "the value is not valid JSON"
      });

      return z.NEVER;
    }
  })
  .pipe(z.record(z.string(), z.unknown()));
const kEnvironmentSchema = z.object({
  PORT: z.coerce
    .number()
    .int()
    .min(0)
    .max(65_535)
    .default(DEFAULT_PORT),
  HOST: z.string().default(DEFAULT_HOST),
  JOLLY_ALLOWED_HOSTS: kCommaList.default([]),
  JOLLY_TRUST_PROXY: z.union([
    kBoolean,
    kCommaList
  ]).default(false),
  JOLLY_SOCKET_COMPRESSION: kBoolean.default(true),
  [PROJECT_ROOT_ENV]: z.string().trim().optional(),
  [PROJECTS_FOLDER_ENV]: z.string().trim().optional(),
  [MASTER_PASSWORD_ENV]: z.string().optional(),
  [TRUSTED_SIGN_IN_SECRET_ENV]: z.string()
    .min(
      TRUSTED_SIGN_IN_SECRET_MIN_LENGTH,
      `the trusted sign-in secret needs ${TRUSTED_SIGN_IN_SECRET_MIN_LENGTH} characters or more`
    )
    .optional(),
  JOLLY_S3_BUCKET: z.string().trim().optional(),
  JOLLY_S3_PREFIX: z.string().trim().optional(),
  JOLLY_S3_ENDPOINT: z.url({ protocol: /^https?$/ }).optional(),
  JOLLY_S3_PATH_STYLE: kBoolean.optional(),
  JOLLY_LOG_LEVEL: z.enum(LOG_LEVELS).default(DEFAULT_LOG_LEVEL),
  JOLLY_LOG_TRANSPORT: z.string().trim().optional(),
  JOLLY_LOG_TRANSPORT_OPTIONS: kJsonObject.optional()
})
  .refine(
    (env) => env[PROJECT_ROOT_ENV] === undefined ||
      env[PROJECTS_FOLDER_ENV] === undefined,
    `set ${PROJECT_ROOT_ENV} or ${PROJECTS_FOLDER_ENV}, not both`
  )
  .refine(
    (env) => env.JOLLY_S3_BUCKET !== undefined || (
      env.JOLLY_S3_PREFIX === undefined &&
      env.JOLLY_S3_ENDPOINT === undefined &&
      env.JOLLY_S3_PATH_STYLE === undefined
    ),
    "the other JOLLY_S3_ variables need JOLLY_S3_BUCKET"
  )
  .refine(
    (env) => env.JOLLY_LOG_TRANSPORT !== undefined ||
      env.JOLLY_LOG_TRANSPORT_OPTIONS === undefined,
    "JOLLY_LOG_TRANSPORT_OPTIONS needs JOLLY_LOG_TRANSPORT"
  );

export interface ServerSettingsData {
  port: number;
  host: string;
  allowedHosts: readonly string[];
  trustProxy: TrustProxy;
  compression: boolean;
  project: string;
  projects?: string;
  masterPassword?: string;
  trustedSignInSecret?: string;
  s3?: S3ProjectStorageOptions;
  log?: ServerLogSettings;
}

export class ServerSettings {
  readonly port: number;
  readonly host: string;
  readonly allowedHosts: readonly string[];
  readonly trustProxy: TrustProxy;
  readonly compression: boolean;
  readonly masterPassword: string | undefined;
  readonly trustedSignInSecret: string | undefined;
  readonly s3: Readonly<S3ProjectStorageOptions> | undefined;
  readonly log: Readonly<ServerLogSettings>;

  #project: string;
  #projects: string | null;

  static parse(
    env: Record<string, string | undefined>
  ): ServerSettings {
    const result = kEnvironmentSchema.safeParse(
      Object.fromEntries(
        Object.entries(env).filter(([, value]) => value?.trim() !== "")
      )
    );
    if (!result.success) {
      throw new TypeError(
        `The server environment is invalid:\n${z.prettifyError(result.error)}`
      );
    }
    const data = result.data;

    return new ServerSettings({
      port: data.PORT,
      host: data.HOST,
      allowedHosts: data.JOLLY_ALLOWED_HOSTS,
      trustProxy: data.JOLLY_TRUST_PROXY,
      compression: data.JOLLY_SOCKET_COMPRESSION,
      project: data[PROJECT_ROOT_ENV] ?? DEFAULT_PROJECT_DIR,
      projects: data[PROJECTS_FOLDER_ENV],
      masterPassword: data[MASTER_PASSWORD_ENV],
      trustedSignInSecret: data[TRUSTED_SIGN_IN_SECRET_ENV],
      s3: data.JOLLY_S3_BUCKET === undefined ?
        undefined :
        {
          bucket: data.JOLLY_S3_BUCKET,
          prefix: data.JOLLY_S3_PREFIX,
          endpoint: data.JOLLY_S3_ENDPOINT,
          pathStyle: data.JOLLY_S3_PATH_STYLE
        },
      log: {
        level: data.JOLLY_LOG_LEVEL,
        transport: data.JOLLY_LOG_TRANSPORT === undefined ?
          undefined :
          {
            target: data.JOLLY_LOG_TRANSPORT,
            options: data.JOLLY_LOG_TRANSPORT_OPTIONS
          }
      }
    });
  }

  constructor(
    data: ServerSettingsData
  ) {
    this.port = data.port;
    this.host = data.host;
    this.allowedHosts = [...data.allowedHosts];
    this.trustProxy = Array.isArray(data.trustProxy)
      ? [...data.trustProxy]
      : data.trustProxy;
    this.compression = data.compression;
    this.masterPassword = data.masterPassword;
    this.trustedSignInSecret = data.trustedSignInSecret;
    this.s3 = data.s3 === undefined ? undefined : { ...data.s3 };
    this.log = { ...data.log };
    this.#project = data.project;
    this.#projects = data.projects ?? null;
  }

  get hostsFolder(): boolean {
    return this.#projects !== null;
  }

  projectRoot(
    base: string
  ): string {
    return path.resolve(base, this.#project);
  }

  openLog(
    base: string
  ): ServerLog {
    return new ServerLog({
      ...this.log,
      base
    });
  }

  hosting(
    base: string
  ): ProjectHosting {
    return this.#projects === null ?
      ProjectHosting.single(this.projectRoot(base)) :
      ProjectHosting.folder(path.resolve(base, this.#projects));
  }

  async projectStorage(): Promise<S3ProjectStorage | undefined> {
    return this.s3 === undefined ?
      undefined :
      S3ProjectStorage.open(this.s3);
  }
}
