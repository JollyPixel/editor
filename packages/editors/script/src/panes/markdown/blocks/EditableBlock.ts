export interface EditableBlock {
  readonly kind: "text" | "code" | "island";
  readonly element: HTMLElement;
  readonly flows: boolean;
  readonly writable: boolean;
  readonly empty: boolean;
  readonly open: boolean;

  enableEditing(source: string): void;
  insert(text: string, range: Range): Range | null;
  markdown(original?: string): string;
}
