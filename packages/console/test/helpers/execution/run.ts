// Import Internal Dependencies
import type { CommandConsole } from "#src/index.ts";

export async function run(
  commands: CommandConsole,
  ...lines: string[]
): Promise<string[]> {
  const printed: string[] = [];
  for (const line of lines) {
    for (const { kind, text } of await commands.submit(line)) {
      printed.push(`${kind}: ${text}`);
    }
  }

  return printed;
}

export function transcript(
  commands: CommandConsole
): string[] {
  return commands.scrollback.map((entry) => `${entry.kind}: ${entry.text}`);
}
