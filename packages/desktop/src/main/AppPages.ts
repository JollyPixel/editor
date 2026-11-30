// Import Third-party Dependencies
import { preferenceOverridesSchema } from "@jolly-pixel/server";
import * as z from "zod";

// Import Internal Dependencies
import {
  ANY_PAGE_CALLS,
  DESKTOP_CALLS,
  STUDIO_CALLS,
  pageChannel,
  type AnyPageCalls,
  type ArgumentKind,
  type ArgumentTypes,
  type DesktopCalls,
  type DesktopEvents,
  type StudioCalls
} from "../ipc/pages.ts";

// CONSTANTS
const kArgumentSchemas: {
  [TKind in ArgumentKind]: z.ZodType<ArgumentTypes[TKind]>;
} = {
  id: z.string().min(1),
  text: z.string(),
  draft: z.object({
    label: z.string(),
    url: z.string()
  }),
  overrides: preferenceOverridesSchema
};

export interface PageContents {
  send(channel: string, ...payload: unknown[]): void;
  getURL(): string;
}

export interface PageWindow {
  readonly webContents: PageContents;
  on(event: "closed", listener: () => void): unknown;
}

export interface PageCall<TContents extends PageContents = PageContents> {
  readonly sender: TContents;
}

export interface PageIpc<TContents extends PageContents = PageContents> {
  handle(
    channel: string,
    listener: (call: PageCall<TContents>, ...args: unknown[]) => unknown
  ): void;
}

export type Desk<TGroup> = {
  [TName in keyof TGroup]: TGroup[TName] extends (
    ...args: infer TArgs
  ) => infer TResult ?
    (...args: TArgs) => TResult | Promise<TResult> :
    never;
};

type DeskMethod = (...args: unknown[]) => unknown;
type SenderCheck = (sender: PageContents) => boolean;
type PageDesk<TContents> = (sender: TContents) => object;
type EventPayload<
  TGroup extends keyof DesktopEvents,
  TEvent extends keyof DesktopEvents[TGroup]
> = Extract<DesktopEvents[TGroup][TEvent], unknown[]>;

export class AppPages<TContents extends PageContents = PageContents> {
  #ipc: PageIpc<TContents>;
  #pages = new Set<PageContents>();

  constructor(
    ipc: PageIpc<TContents>
  ) {
    this.#ipc = ipc;
  }

  register(
    window: PageWindow
  ): void {
    const contents = window.webContents;
    this.#pages.add(contents);
    window.on("closed", () => this.#pages.delete(contents));
  }

  serve<TGroup extends keyof DesktopCalls & string>(
    group: TGroup,
    desk: Desk<DesktopCalls[TGroup]>
  ): void {
    this.#serve(
      group,
      DESKTOP_CALLS[group],
      () => desk,
      (sender) => this.#pages.has(sender)
    );
  }

  serveStudio<TGroup extends keyof StudioCalls & string>(
    group: TGroup,
    desk: Desk<StudioCalls[TGroup]>
  ): void {
    this.#serve(
      group,
      STUDIO_CALLS[group],
      () => desk,
      (sender) => !this.#pages.has(sender)
    );
  }

  serveAnyPage<TGroup extends keyof AnyPageCalls & string>(
    group: TGroup,
    pageDesk: (sender: TContents) => Desk<AnyPageCalls[TGroup]>
  ): void {
    this.#serve(
      group,
      ANY_PAGE_CALLS[group],
      pageDesk,
      () => true
    );
  }

  broadcast<
    TGroup extends keyof DesktopEvents & string,
    TEvent extends keyof DesktopEvents[TGroup] & string
  >(
    group: TGroup,
    event: TEvent,
    ...payload: EventPayload<TGroup, TEvent>
  ): void {
    const channel = pageChannel(group, event);
    for (const contents of this.#pages) {
      contents.send(channel, ...payload);
    }
  }

  #serve(
    group: string,
    calls: Readonly<Record<string, readonly ArgumentKind[]>>,
    pageDesk: PageDesk<TContents>,
    answers: SenderCheck
  ): void {
    for (const [name, kinds] of Object.entries(calls)) {
      const channel = pageChannel(group, name);
      this.#ipc.handle(channel, (call, ...args) => {
        if (!answers(call.sender)) {
          throw new Error(`"${call.sender.getURL()}" cannot call "${channel}".`);
        }

        const desk = pageDesk(call.sender);
        const method = Reflect.get(desk, name) as DeskMethod;

        return method.apply(desk, checked(channel, kinds, args));
      });
    }
  }
}

function checked(
  channel: string,
  kinds: readonly ArgumentKind[],
  args: unknown[]
): unknown[] {
  if (args.length !== kinds.length) {
    throw new Error(`"${channel}" takes ${kinds.length} arguments.`);
  }

  return kinds.map((kind, index) => kArgumentSchemas[kind].parse(args[index]));
}
