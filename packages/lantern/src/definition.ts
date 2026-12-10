// Import Third-party Dependencies
import * as z from "zod/mini";

// CONSTANTS
export const DOTTED_ID = z.string().check(
  z.regex(
    /^[A-Za-z][\w-]*(?:\.[A-Za-z][\w-]*)*$/,
    "must be a dotted identifier such as \"voxel-map.basics\""
  )
);
export const NON_BLANK = z.string().check(
  z.refine((value) => value.trim() !== "", "must not be blank")
);
export const POSITIVE_INTEGER = z.int("must be a positive integer").check(
  z.positive("must be a positive integer")
);

export function uniqueIds<TItem extends { id: string; }>(
  context: z.core.ParsePayload<TItem[]>
): void {
  const ids = new Set<string>();
  for (const [index, item] of context.value.entries()) {
    if (ids.has(item.id)) {
      context.issues.push({
        code: "custom",
        input: item.id,
        path: [index, "id"],
        message: `repeats "${item.id}"`
      });
    }
    ids.add(item.id);
  }
}

export function fieldPath(
  path: readonly PropertyKey[]
): string {
  return path.reduce<string>((field, key) => {
    if (typeof key === "number") {
      return `${field}[${key}]`;
    }

    return field === "" ? String(key) : `${field}.${String(key)}`;
  }, "");
}
