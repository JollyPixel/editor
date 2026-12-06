// Import Third-party Dependencies
import { Username } from "@jolly-pixel/accounts";

export function suggestUsername(
  name: string
): string {
  const cleaned = name
    .normalize("NFKC")
    .trim()
    .replace(/\s+/gu, "-")
    .replace(/[^\p{L}\p{N}_.-]/gu, "")
    .replace(/^[^\p{L}\p{N}]+/u, "")
    .slice(0, Username.MAX_LENGTH);

  return cleaned.length < Username.MIN_LENGTH ? "" : cleaned;
}
