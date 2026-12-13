export function escapeGlob(
  value: string
): string {
  return value.replace(/[[\]*?]/g, (character) => `[${character}]`);
}
