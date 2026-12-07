export type FieldDescriptionDisplay = "block" | "tooltip" | "caption";

export type DescriptionPlacement = "none" | "block" | "tooltip" | "caption";

export function placeDescription(
  display: FieldDescriptionDisplay,
  description: string,
  labelled: boolean
): DescriptionPlacement {
  if (description === "") {
    return "none";
  }

  return display === "caption" && !labelled ? "block" : display;
}
