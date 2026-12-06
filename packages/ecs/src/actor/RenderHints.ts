export interface RenderHintsJSON {
  static?: boolean;
  batch?: boolean;
}

export class RenderHints {
  static readonly NONE = new RenderHints(false, false);

  readonly static: boolean;
  readonly batch: boolean;

  constructor(
    isStatic: boolean,
    batch: boolean
  ) {
    this.static = isStatic;
    this.batch = batch;
  }

  inherit(
    hints: Readonly<RenderHintsJSON> | undefined
  ): RenderHints {
    if (hints === undefined) {
      return this;
    }

    const isStatic = hints.static ?? this.static;
    const batch = hints.batch ?? this.batch;

    return isStatic === this.static && batch === this.batch ?
      this :
      new RenderHints(isStatic, batch);
  }
}
