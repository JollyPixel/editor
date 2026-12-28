export interface VisibilityDocument extends EventTarget {
  readonly visibilityState: DocumentVisibilityState;
}

export type VisibilityListener = (visible: boolean) => void;

export class EditorVisibility {
  static #page: EditorVisibility | null = null;

  static get page(): EditorVisibility {
    EditorVisibility.#page ??= new EditorVisibility(document);

    return EditorVisibility.#page;
  }

  #document: VisibilityDocument;
  #shown = true;
  #visible: boolean;
  #listeners = new Set<VisibilityListener>();

  constructor(
    document: VisibilityDocument
  ) {
    this.#document = document;
    this.#visible = this.#isVisible();
    document.addEventListener("visibilitychange", () => this.#refresh());
  }

  get visible(): boolean {
    return this.#visible;
  }

  get shown(): boolean {
    return this.#shown;
  }

  set shown(
    value: boolean
  ) {
    this.#shown = value;
    this.#refresh();
  }

  watch(
    listener: VisibilityListener,
    signal: AbortSignal
  ): void {
    if (signal.aborted) {
      return;
    }

    this.#listeners.add(listener);
    signal.addEventListener("abort", () => this.#listeners.delete(listener), {
      once: true
    });
    listener(this.#visible);
  }

  #isVisible(): boolean {
    return this.#shown && this.#document.visibilityState === "visible";
  }

  #refresh(): void {
    const visible = this.#isVisible();
    if (visible === this.#visible) {
      return;
    }

    this.#visible = visible;
    for (const listener of [...this.#listeners]) {
      listener(visible);
    }
  }
}
