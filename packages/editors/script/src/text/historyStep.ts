export type HistoryStep = "undo" | "redo";

// CONSTANTS
const kInputSteps: ReadonlyMap<string, HistoryStep> = new Map([
  ["historyUndo", "undo"],
  ["historyRedo", "redo"]
]);

export function inputHistoryStep(
  event: Pick<InputEvent, "inputType">
): HistoryStep | null {
  return kInputSteps.get(event.inputType) ?? null;
}

export function keyHistoryStep(
  event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">
): HistoryStep | null {
  if (event.altKey || !(event.ctrlKey || event.metaKey)) {
    return null;
  }

  switch (event.key.toLowerCase()) {
    case "z":
      return event.shiftKey ? "redo" : "undo";
    case "y":
      return "redo";
    default:
      return null;
  }
}
