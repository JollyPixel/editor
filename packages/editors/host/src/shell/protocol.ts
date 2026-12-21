// Import Third-party Dependencies
import {
  DENSITIES,
  NOTIFICATION_TONES,
  THEME_MODES
} from "@jolly-pixel/ui";
import * as z from "zod/mini";

// Import Internal Dependencies
import { EDITOR_STATES } from "./EditorState.ts";

// CONSTANTS
export const PLAY_SCOPES = ["game", "scene"] as const;
const kOverridesSchema = z.record(z.string(), z.unknown());
const kAppearanceSchema = z.object({
  theme: z.enum(THEME_MODES),
  density: z.enum(DENSITIES)
});
const kNotificationSchema = z.object({
  tone: z.enum(NOTIFICATION_TONES),
  title: z.string(),
  message: z.optional(z.string()),
  progress: z.optional(z.nullable(z.number())),
  source: z.optional(z.string()),
  duration: z.optional(z.nullable(z.number()))
});
const kLaunchIdentitySchema = z.object({
  username: z.string().check(z.trim(), z.minLength(1)),
  peerId: z.string().check(z.minLength(1)),
  avatar: z.catch(z.optional(z.string()), undefined)
});
const kProjectSchema = z.object({
  layers: z.object({
    render: z.array(z.string()),
    collision: z.array(z.string())
  }),
  runtimeOptions: z.record(z.string(), z.unknown())
});
const kLaunchPortsSchema = z.object({
  catalog: z.optional(z.instanceof(MessagePort)),
  console: z.optional(z.instanceof(MessagePort))
});
const kFrameMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("jolly-ready")
  }),
  z.object({
    type: z.literal("jolly-open-asset"),
    target: z.string(),
    reveal: z.optional(z.string())
  }),
  z.object({
    type: z.literal("jolly-toggle-console")
  }),
  z.object({
    type: z.literal("jolly-toggle-window")
  }),
  z.object({
    type: z.literal("jolly-play"),
    scope: z.enum(PLAY_SCOPES)
  }),
  z.object({
    type: z.literal("jolly-session-refused")
  }),
  z.object({
    type: z.literal("jolly-unsaved"),
    unsaved: z.boolean()
  }),
  z.object({
    type: z.literal("jolly-editor-state"),
    state: z.enum(EDITOR_STATES)
  }),
  z.object({
    type: z.literal("jolly-view-mirrored"),
    mirrored: z.boolean()
  }),
  z.object({
    type: z.literal("jolly-in-eye"),
    personId: z.string().check(z.minLength(1))
  }),
  z.object({
    type: z.literal("jolly-update-preferences"),
    scope: z.string(),
    patch: kOverridesSchema
  }),
  z.object({
    type: z.literal("jolly-notification"),
    id: z.string(),
    notification: kNotificationSchema
  }),
  z.object({
    type: z.literal("jolly-notification-update"),
    id: z.string(),
    patch: z.partial(kNotificationSchema)
  }),
  z.object({
    type: z.literal("jolly-notification-dismiss"),
    id: z.string()
  })
]);
const kLaunchMessageSchema = z.object({
  type: z.literal("jolly-launch"),
  target: z.string(),
  tag: z.catch(z.optional(z.string()), undefined),
  reveal: z.catch(z.optional(z.string()), undefined),
  joinPeer: z.catch(z.optional(z.string()), undefined),
  followPeer: z.catch(z.optional(z.string()), undefined),
  appearance: z.catch(z.optional(kAppearanceSchema), undefined),
  identity: z.catch(z.nullable(kLaunchIdentitySchema), null),
  socket: z.catch(z.optional(z.url()), undefined),
  preferences: z.catch(z.record(z.string(), kOverridesSchema), {}),
  project: z.catch(z.optional(kProjectSchema), undefined),
  visible: z.catch(z.boolean(), true),
  ports: z.catch(kLaunchPortsSchema, {})
});
const kShellMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("jolly-appearance"),
    appearance: kAppearanceSchema
  }),
  z.object({
    type: z.literal("jolly-preferences"),
    scope: z.string(),
    overrides: kOverridesSchema
  }),
  z.object({
    type: z.literal("jolly-session-renewed")
  }),
  z.object({
    type: z.literal("jolly-reveal"),
    key: z.string()
  }),
  z.object({
    type: z.literal("jolly-join-peer"),
    personId: z.string()
  }),
  z.object({
    type: z.literal("jolly-follow-peer"),
    personId: z.nullable(z.string())
  }),
  z.object({
    type: z.literal("jolly-view"),
    tag: z.nullable(z.string())
  }),
  z.object({
    type: z.literal("jolly-project"),
    project: kProjectSchema
  }),
  z.object({
    type: z.literal("jolly-visibility"),
    visible: z.boolean()
  }),
  z.object({
    type: z.literal("jolly-profile-capture"),
    frames: z.int().check(z.positive()),
    timeoutMs: z.int().check(z.positive())
  }),
  z.object({
    type: z.literal("jolly-snapshot"),
    size: z.int().check(z.positive()),
    timeoutMs: z.int().check(z.positive())
  })
]);
const kProfileCaptureReplySchema = portReplySchema(z.unknown());
const kSnapshotReplySchema = portReplySchema(
  z.custom<Uint8Array<ArrayBuffer>>((data) => data instanceof Uint8Array)
);

export type PlayScope = typeof PLAY_SCOPES[number];

export type FrameMessage = z.output<typeof kFrameMessageSchema>;
export type ShellMessage = z.output<typeof kShellMessageSchema>;

export type NotificationMessage = Extract<FrameMessage, {
  type:
    | "jolly-notification"
    | "jolly-notification-update"
    | "jolly-notification-dismiss";
}>;
export type ShellCommand = Exclude<
  FrameMessage,
  NotificationMessage | { type: "jolly-ready"; }
>;
export type ProfileCaptureRequest = Omit<
  Extract<ShellMessage, { type: "jolly-profile-capture"; }>,
  "type"
>;
export type PortReply<TResult> =
  | { error: null; result: TResult; }
  | { error: string; result: null; };
export type ProfileCaptureReply = PortReply<unknown>;
export type SnapshotRequest = Omit<
  Extract<ShellMessage, { type: "jolly-snapshot"; }>,
  "type"
>;
export type SnapshotReply = PortReply<Uint8Array<ArrayBuffer>>;

export type LaunchMessage = z.output<typeof kLaunchMessageSchema>;
export type LaunchIdentity = z.output<typeof kLaunchIdentitySchema>;
export type LaunchPorts = z.output<typeof kLaunchPortsSchema>;

export function parseFrameMessage(
  data: unknown
): FrameMessage | undefined {
  const parsed = kFrameMessageSchema.safeParse(data);

  return parsed.success ? parsed.data : undefined;
}

export function parseLaunchMessage(
  data: unknown
): LaunchMessage | undefined {
  const parsed = kLaunchMessageSchema.safeParse(data);

  return parsed.success ? parsed.data : undefined;
}

export function parseProfileCaptureReply(
  data: unknown
): ProfileCaptureReply | undefined {
  const parsed = kProfileCaptureReplySchema.safeParse(data);

  return parsed.success ? parsed.data : undefined;
}

export function parseSnapshotReply(
  data: unknown
): SnapshotReply | undefined {
  const parsed = kSnapshotReplySchema.safeParse(data);

  return parsed.success ? parsed.data : undefined;
}

function portReplySchema<TResult extends z.ZodMiniType>(
  result: TResult
) {
  return z.union([
    z.object({
      error: z.null(),
      result
    }),
    z.object({
      error: z.string(),
      result: z.null()
    })
  ]);
}

export function parseShellMessage(
  data: unknown
): ShellMessage | undefined {
  const parsed = kShellMessageSchema.safeParse(data);

  return parsed.success ? parsed.data : undefined;
}
