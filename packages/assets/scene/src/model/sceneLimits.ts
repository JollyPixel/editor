// CONSTANTS
export const COMPONENT_DATA_MAX_LENGTH = 65_536;

export function fitsDataLimit(
  data: unknown
): boolean {
  return JSON.stringify(data).length <= COMPONENT_DATA_MAX_LENGTH;
}

export function isPlainId(
  id: string
): boolean {
  return !id.includes("/");
}
