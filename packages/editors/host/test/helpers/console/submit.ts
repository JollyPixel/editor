// Import Third-party Dependencies
import type { CommandConsole } from "@jolly-pixel/console";

export async function submit(
  commands: CommandConsole,
  line: string
): Promise<string> {
  const printed = await commands.submit(line);

  return printed.map((entry) => `${entry.kind}: ${entry.text}`).join("\n");
}
