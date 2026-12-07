// Import Third-party Dependencies
import type { IconName } from "@jolly-pixel/ui";

export interface LinkBadge {
  label: string;
  icon: IconName;
}

interface LinkPlatform extends LinkBadge {
  hosts: readonly string[];
}

// CONSTANTS
const kWebsiteIcon: IconName = "web";
const kPlatforms: readonly LinkPlatform[] = [
  {
    label: "YouTube",
    icon: "brand-youtube",
    hosts: ["youtube.com", "youtu.be"]
  },
  {
    label: "X",
    icon: "brand-x",
    hosts: ["x.com", "twitter.com"]
  },
  {
    label: "GitHub",
    icon: "brand-github",
    hosts: ["github.com"]
  },
  {
    label: "Discord",
    icon: "brand-discord",
    hosts: ["discord.gg", "discord.com"]
  },
  {
    label: "itch.io",
    icon: "brand-itch",
    hosts: ["itch.io"]
  },
  {
    label: "Bluesky",
    icon: "brand-bluesky",
    hosts: ["bsky.app"]
  },
  {
    label: "Twitch",
    icon: "brand-twitch",
    hosts: ["twitch.tv"]
  },
  {
    label: "Reddit",
    icon: "brand-reddit",
    hosts: ["reddit.com"]
  },
  {
    label: "Steam",
    icon: "brand-steam",
    hosts: ["store.steampowered.com", "steamcommunity.com"]
  }
];

export const LINK_PLATFORM_NAMES: readonly string[] = kPlatforms.map(
  ({ label }) => label
);

export function linkBadge(
  url: string
): LinkBadge {
  const host = new URL(url).hostname;
  const platform = kPlatforms.find(
    ({ hosts }) => hosts.some((known) => host === known || host.endsWith(`.${known}`))
  );

  return {
    label: platform?.label ?? host.replace(/^www\./, ""),
    icon: platform?.icon ?? kWebsiteIcon
  };
}
