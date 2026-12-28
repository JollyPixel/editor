// CONSTANTS
export const GOLEM_CHAT_MODES = ["standalone", "channel", "bridged"] as const;

export type GolemChatMode = typeof GOLEM_CHAT_MODES[number];
