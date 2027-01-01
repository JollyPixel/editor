// Import Third-party Dependencies
import {
  LitElement,
  html,
  nothing,
  type TemplateResult
} from "lit";
import {
  customElement,
  query,
  state
} from "lit/decorators.js";
import {
  createRef,
  ref
} from "lit/directives/ref.js";
import { CATALOG_ROOM } from "@jolly-pixel/asset-server/client";
import type {
  CatalogShare,
  RoomSource
} from "@jolly-pixel/editor.host";
import { DESKTOP_FRAME_KEY } from "@jolly-pixel/editor.host/desktop-frame";
import {
  LazyTemplate,
  NotificationQueue
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/context-menu";
import "@jolly-pixel/ui/elements/notifications";
import "@jolly-pixel/ui/elements/tab";
import "@jolly-pixel/ui/elements/tabs";
import "@jolly-pixel/ui/elements/toolbar";
import { errorMessage } from "@jolly-pixel/utils";
import type { PreferenceScopes } from "@jolly-pixel/server";

// Import Internal Dependencies
import type { AssetBrowserOptions } from "./assets/AssetBrowser.ts";
import { AssetKindSet } from "../catalog/AssetKindSet.ts";
import { ChangeController } from "./ChangeController.ts";
import { studioStyles } from "./studioStyles.ts";
import {
  STUDIO_USER_CHANGE,
  type StudioUser
} from "../accounts/StudioUser.ts";
import {
  StudioSession,
  type AssetOpenOptions,
  type StudioSessionOptions
} from "./StudioSession.ts";
import {
  DEBUG_TAB_ID,
  DOCS_TAB_ID,
  SETTINGS_TAB_ID,
  STUDIO_PAGES,
  type StudioPage,
  type StudioPageId
} from "./studioPages.ts";
import { SettingsSections } from "./settings/SettingsSections.ts";
import type { SettingsOpenEvent } from "./settings/SettingsOpenEvent.ts";
import { DocsLibrary } from "./docs/DocsLibrary.ts";
import type { StudioDocs } from "./docs/StudioDocs.ts";
import type { StudioPlay } from "../play/StudioPlay.ts";
import { BrowserState } from "../browser/BrowserState.ts";
import type { StudioErrorEvent } from "./StudioErrorEvent.ts";
import {
  HOME_TAB_ID,
  type ShellPage
} from "../tabs/EditorTabs.ts";
import { TabMenu } from "../tabs/TabMenu.ts";
import type { StudioSettings } from "./settings/StudioSettings.ts";
import { StudioAgentChat } from "../golem/StudioAgentChat.ts";
import { StudioRequests } from "../golem/StudioRequests.ts";
import { CatalogPresence } from "../catalog/CatalogPresence.ts";
import {
  IN_EYE_CHANGE,
  InEye,
  type InEyeView
} from "./following/InEye.ts";
import "./following/InEyeFrame.ts";
import { InEyeLock } from "./following/InEyeLock.ts";
import "./following/PlayingNotice.ts";
import "./following/Watchers.ts";
import type { GolemConsoleHost } from "./golem/golemConsole.ts";
import type { ProjectReadmeOptions } from "./home/ProjectReadme.ts";
import "./home/StudioHome.ts";
import "./account/AccountBadge.ts";
import "./account/GuestBadge.ts";
import "./play/PlayButton.ts";
import "./header/HeaderActions.ts";
import "./header/ProjectSwitcher.ts";
import type { HostedProject } from "../projects/HostedProject.ts";
import "./golem/GolemChatPane.ts";

interface LazyPage {
  readonly page: StudioPage;
  readonly template: LazyTemplate;
}

export interface StudioOptions extends Pick<
  StudioSessionOptions,
  "editors" | "scopes" | "console" | "confirmEvict" | "confirmClose"
> {
  share: CatalogShare;
  rooms: RoomSource;
  user: StudioUser;
  hosted: HostedProject | null;
  settings: SettingsSections;
  docs: DocsLibrary;
}

@customElement("jolly-studio")
export class Studio extends LitElement implements GolemConsoleHost {
  static override styles = studioStyles;

  @state()
  declare _assets: AssetBrowserOptions | null;

  @state()
  declare _readme: ProjectReadmeOptions | null;

  @state()
  declare _sections: SettingsSections;

  @state()
  declare _docsLibrary: DocsLibrary;

  @state()
  declare _hosted: HostedProject | null;

  @query("jolly-tabs")
  declare _strip: HTMLElementTagNameMap["jolly-tabs"] | null;

  @query("#editor-frames")
  declare _frames: HTMLElement | null;

  @query("#studio-home")
  declare _home: HTMLElementTagNameMap["studio-home"] | null;

  @query("studio-settings")
  declare _settingsPage: StudioSettings | null;

  @query("studio-docs")
  declare _docsPage: StudioDocs | null;

  @query("#tab-menu")
  declare _tabMenu: HTMLElementTagNameMap["jolly-context-menu"] | null;

  @query("jolly-notifications")
  declare _notifications: HTMLElementTagNameMap["jolly-notifications"] | null;

  @query("studio-golem-chat")
  declare _golemChat: HTMLElementTagNameMap["studio-golem-chat"] | null;

  @state()
  declare _agentChat: StudioAgentChat | null;

  @state()
  declare _play: StudioPlay | null;

  @state()
  declare _watching: InEyeView | null;

  @state()
  declare _editorShown: boolean;

  @query("studio-in-eye")
  declare _inEyeFrame: HTMLElementTagNameMap["studio-in-eye"] | null;

  #session: StudioSession | null = null;
  #requests: StudioRequests | null = null;
  #tabActions: TabMenu | null = null;
  #presence: CatalogPresence | null = null;
  #inEye: InEye | null = null;
  #scopes: PreferenceScopes | null = null;
  #browserState = new BrowserState();
  #homeTab = createRef<HTMLElementTagNameMap["jolly-tab"]>();
  #pages = new Map<string, LazyPage>(STUDIO_PAGES.map((page) => [
    page.id,
    {
      page,
      template: new LazyTemplate(this, page.load)
    }
  ]));
  #notifications = new NotificationQueue();
  #user = new ChangeController<StudioUser>(
    this,
    STUDIO_USER_CHANGE,
    (user) => [
      user.onPreferenceError((message) => this.#fail(message))
    ]
  );

  constructor() {
    super();
    this._assets = null;
    this._readme = null;
    this._play = null;
    this._watching = null;
    this._editorShown = false;
    this.addController(new InEyeLock({
      locked: () => this._watching !== null,
      spared: () => [
        this._inEyeFrame,
        this.renderRoot.querySelector("studio-playing-notice"),
        this._golemChat,
        this._notifications,
        this._home?.usersPane ?? null
      ],
      onEscape: () => this.#inEye?.stop(),
      onRefusedInput: () => this._inEyeFrame?.pulse()
    }));
    this._agentChat = null;
    this._sections = SettingsSections.EMPTY;
    this._docsLibrary = DocsLibrary.EMPTY;
    this._hosted = null;
  }

  async attach(
    options: StudioOptions
  ): Promise<void> {
    await this.updateComplete;
    const homeTab = this.#homeTab.value;
    const pages = this.#shellPages();
    if (
      this._strip === null ||
      homeTab === undefined ||
      this._frames === null ||
      this._home === null ||
      pages === null
    ) {
      throw new Error("The studio must be connected before it is attached.");
    }

    this.#session?.dispose();
    const { share, user } = options;
    const { catalog } = share;
    const session = new StudioSession({
      catalog,
      share,
      user,
      scopes: options.scopes,
      editors: options.editors,
      console: options.console,
      confirmEvict: options.confirmEvict,
      confirmClose: options.confirmClose,
      slots: {
        strip: this._strip,
        homeTab,
        frames: this._frames,
        home: this._home,
        pages
      },
      browserState: this.#browserState,
      notifications: this.#notifications,
      restoresWindows: window[DESKTOP_FRAME_KEY] !== undefined,
      onTabsChange: this.#onTabsChange,
      onInEyeRequest: (personId) => this.#inEye?.start(personId),
      onViewSyncChange: () => this.#inEye?.refresh(),
      play: user.playTarget ?? undefined
    });
    this.#session = session;
    this._play = session.play;
    this.#scopes = options.scopes;
    this._sections = options.settings;
    this._docsLibrary = options.docs;
    this._hosted = options.hosted;
    this.#user.attach(user);
    this._agentChat?.dispose();
    this.#requests?.dispose();
    this.#inEye?.dispose();
    this.#inEye = null;
    this._watching = null;
    this.#presence?.dispose();
    this.#presence = null;
    this._agentChat = user.kind === "member" ?
      StudioAgentChat.join(user.client, this.#notifications, user.agentTokens) :
      null;
    this.#requests = user.kind === "member" ?
      StudioRequests.join(user.client, session, session.play) :
      null;
    if (user.online) {
      this.#presence = new CatalogPresence(user.client.room(CATALOG_ROOM));
      const inEye = new InEye(
        this.#presence,
        session,
        this.#notifications,
        this.#openPlace
      );
      inEye.addEventListener(IN_EYE_CHANGE, () => {
        this._watching = inEye.view;
      });
      this.#inEye = inEye;
    }
    this._assets = {
      catalog,
      kinds: session.kinds,
      kindFilter: user.project,
      presence: this.#presence,
      shares: user.shares,
      browserState: this.#browserState,
      notifications: this.#notifications,
      previews: session.previews
    };
    this._readme = {
      catalog,
      kinds: session.kinds,
      rooms: options.rooms
    };
    await session.restoreTabs();
    this.#onTabsChange();
  }

  openSettings(
    section?: string
  ): void {
    if (section !== undefined) {
      this.#browserState.settingsSection = section;
      this._settingsPage?.requestUpdate();
    }
    this.#session?.tabs.openPage(SETTINGS_TAB_ID);
  }

  openDocs(
    page?: string
  ): void {
    if (page !== undefined) {
      this.#browserState.docsPage = page;
      this._docsPage?.requestUpdate();
    }
    this.#session?.tabs.openPage(DOCS_TAB_ID);
  }

  openGolemChat(
    message?: string
  ): void {
    const chat = this._agentChat;
    if (chat === null) {
      return;
    }

    chat.show();
    if (message !== undefined && message.trim() !== "") {
      chat.say(message).catch((error: unknown) => {
        this.#fail(`Message not sent: ${errorMessage(error)}`);
      });
    }
    void this._golemChat?.focusPrompt();
  }

  stopGolems(): number {
    return this._agentChat?.stopOwnBridges() ?? 0;
  }

  reloadEditor(
    name: string
  ): void {
    this.#session?.reloadEditor(name);
  }

  openAsset(
    assetId: string,
    options: Pick<AssetOpenOptions, "tag" | "reveal" | "joinPeer" | "place"> = {}
  ): Promise<boolean> {
    return this.#session?.openAsset(
      assetId,
      options
    ) ?? Promise.resolve(false);
  }

  protected override firstUpdated(): void {
    this._notifications?.attach(this.#notifications);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener("focus", this.#takeAttention);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener("focus", this.#takeAttention);
    this.#inEye?.dispose();
    this.#inEye = null;
    this.#session?.dispose();
    this.#session = null;
    this._agentChat?.dispose();
    this._agentChat = null;
    this.#requests?.dispose();
    this.#requests = null;
    this.#presence?.dispose();
    this.#presence = null;
    this.#notifications.dispose();
  }

  override render(): TemplateResult {
    const user = this.#user.current;
    const account = user?.account ?? null;

    return html`
      <jolly-title-bar>JollyPixel</jolly-title-bar>
      <header
        id="studio-header"
        class=${this._watching === null ? "" : "watching"}
        ?inert=${this._watching !== null}
      >
        <studio-project-switcher
          .project=${this._hosted}
        ></studio-project-switcher>
        <jolly-tabs
          id="editor-tabs"
          reorderable
          value=${HOME_TAB_ID}
          @jolly-tab-context-request=${this.#openTabMenu}
          @jolly-tab-action=${this.#onTabWindowAction}
          @jolly-tab-detach=${this.#onTabDetach}
        >
          <jolly-tab
            ${ref(this.#homeTab)}
            value=${HOME_TAB_ID}
            label="Home"
            icon="home"
            icon-only
            fixed
          ></jolly-tab>
        </jolly-tabs>
        <jolly-context-menu
          id="tab-menu"
          label="Tab actions"
          @jolly-context-action=${this.#onTabAction}
        ></jolly-context-menu>
        <jolly-toolbar id="studio-actions" label="Studio actions">
          <studio-play-button
            .play=${this._play}
            ?pending=${this._assets === null}
            @settings-open=${this.#openSettings}
          ></studio-play-button>
          <div class="divider" role="separator"></div>
          <studio-header-actions
            .user=${user}
            .browserState=${this.#browserState}
            .notifications=${this.#notifications}
            .play=${this._play}
            .agentChat=${this._agentChat}
            @console-toggle=${this.#toggleConsole}
            @settings-open=${this.#openSettings}
            @docs-open=${this.#openDocs}
            @golem-chat-toggle=${this.#toggleGolemChat}
          ></studio-header-actions>
          <div class="divider" role="separator"></div>
          ${this.#presence === null ? nothing : html`
            <studio-watchers .presence=${this.#presence}></studio-watchers>
          `}
          ${account === null ? nothing : html`
            <div class="divider" role="separator"></div>
            <studio-account
              .account=${account}
              .avatar=${account.avatar ?? ""}
              @settings-open=${this.#openSettings}
            ></studio-account>
          `}
          <studio-guest
            .guest=${user?.kind === "guest" ? user : null}
          ></studio-guest>
        </jolly-toolbar>
      </header>
      <studio-in-eye
        .view=${this._watching}
        @in-eye-stop=${this.#stopInEye}
      ></studio-in-eye>
      <div id="studio-body">
        <section id="workbench">
          <div
            id="editor-frames"
            ?inert=${this._watching !== null && this._editorShown}
          >
            <studio-home
              id="studio-home"
              role="region"
              aria-label="Home"
              .assets=${this._assets}
              .readme=${this._readme}
              @asset-open=${this.#onAssetOpen}
              @in-eye-start=${this.#startInEye}
              .user=${user}
              .agentChat=${this._agentChat}
              .browserState=${this.#browserState}
              @studio-error=${this.#logError}
            ></studio-home>
            ${[...this.#pages.values()].map(({ page, template }) => html`
              <div
                class="studio-page"
                data-page=${page.id}
                role="region"
                aria-label=${page.label}
                hidden
              >${template.render(() => this.#pageContent(page.id, user))}</div>
            `)}
          </div>
          <jolly-notifications></jolly-notifications>
        </section>
        ${this._agentChat === null ? nothing : html`
          <studio-golem-chat
            role="complementary"
            aria-label="Golem chat"
            .chat=${this._agentChat}
            .catalog=${this._assets?.catalog ?? null}
            @settings-open=${this.#openSettings}
            @asset-open=${this.#onAssetOpen}
          ></studio-golem-chat>
        `}
      </div>
    `;
  }

  #pageContent(
    id: StudioPageId,
    user: StudioUser | null
  ): TemplateResult | typeof nothing {
    switch (id) {
      case SETTINGS_TAB_ID:
        return html`
          <studio-settings
            .sections=${this._sections}
            .scopes=${this.#scopes}
            .user=${user}
            .catalog=${this._assets?.catalog ?? null}
            .kinds=${this._assets?.kinds ?? AssetKindSet.EMPTY}
            .browserState=${this.#browserState}
            @settings-section-change=${this.#showWhereabouts}
            @avatar-change=${this.#replaceAvatar}
            @sign-out=${this.#signOut}
            @asset-open=${this.#onAssetOpen}
          ></studio-settings>
        `;
      case DOCS_TAB_ID:
        return html`
          <studio-docs
            .library=${this._docsLibrary}
            .browserState=${this.#browserState}
          ></studio-docs>
        `;
      case DEBUG_TAB_ID:
        if (this._watching?.playing) {
          return html`
            <studio-playing-notice
              .player=${this._watching.through ?? this._watching.peer}
              ?playable=${this._play !== null}
              @in-eye-play=${this.#stopInEyeAndPlay}
            ></studio-playing-notice>
          `;
        }

        return this._play === null ?
          nothing :
          html`
            <studio-debug
              .log=${this._play.log}
              .profiler=${this._play}
              @asset-open=${this.#onAssetOpen}
            ></studio-debug>
          `;
      default:
        return id satisfies never;
    }
  }

  #shellPages(): ShellPage[] | null {
    const pages: ShellPage[] = [];
    for (const { page } of this.#pages.values()) {
      const element = this.renderRoot.querySelector<HTMLElement>(
        `.studio-page[data-page="${page.id}"]`
      );
      if (element === null) {
        return null;
      }
      pages.push({
        id: page.id,
        label: page.label,
        icon: page.icon,
        restored: page.restored,
        element
      });
    }

    return pages;
  }

  readonly #signOut = (): void => {
    const user = this.#user.current;
    if (user?.kind === "member") {
      void user.signOut();
    }
  };

  readonly #replaceAvatar = async(
    event: HTMLElementEventMap["avatar-change"]
  ): Promise<void> => {
    const user = this.#user.current;
    if (user?.kind !== "member") {
      return;
    }

    try {
      await user.replaceAvatar(event.detail.image);
    }
    catch (error) {
      this.#fail(
        `Avatar not changed: ${errorMessage(error)}`
      );
    }
  };

  readonly #onTabsChange = (): void => {
    const tabs = this.#session?.tabs;
    if (tabs === undefined) {
      return;
    }

    this._editorShown = tabs.has(tabs.active);
    this.#showWhereabouts();
    this.#requests?.publish();
    const lazy = this.#pages.get(tabs.active);
    if (lazy !== undefined) {
      void lazy.template.ready().catch((error: unknown) => {
        this.#fail(
          `${lazy.page.label} failed to load: ${errorMessage(error)}`
        );
      });
    }
  };

  readonly #startInEye = (
    event: HTMLElementEventMap["in-eye-start"]
  ): void => {
    this.#inEye?.start(event.detail.personId);
  };

  readonly #stopInEye = (): void => {
    this.#inEye?.stop();
  };

  readonly #stopInEyeAndPlay = (): void => {
    this.#inEye?.stop();
    this._play?.play("game");
  };

  readonly #showWhereabouts = (): void => {
    const tabs = this.#session?.tabs;
    if (tabs === undefined) {
      return;
    }

    const section = tabs.active === SETTINGS_TAB_ID ?
      this._sections.find(this.#browserState.settingsSection) ?? this._sections.first :
      undefined;
    this.#presence?.showTabs(tabs.ids(), tabs.active, section?.id ?? null);
  };

  readonly #openPlace = (
    placeId: string,
    section: string | null
  ): void => {
    const tabs = this.#session?.tabs;
    if (
      placeId === SETTINGS_TAB_ID &&
      section !== null &&
      this._sections.find(section) !== undefined
    ) {
      this.openSettings(section);
    }
    else if (placeId === HOME_TAB_ID) {
      tabs?.focus(HOME_TAB_ID);
    }
    else {
      tabs?.openPage(placeId);
    }
  };

  readonly #takeAttention = (): void => {
    this.#presence?.takeAttention();
  };

  readonly #toggleConsole = (): void => {
    this.#session?.toggleConsole();
  };

  readonly #toggleGolemChat = (): void => {
    if (this._agentChat?.visible) {
      this._agentChat.hide();
    }
    else {
      this.openGolemChat();
    }
  };

  readonly #openSettings = (
    event: SettingsOpenEvent
  ): void => {
    this.openSettings(event.section);
  };

  readonly #openDocs = (): void => {
    this.openDocs();
  };

  readonly #openTabMenu = (
    event: HTMLElementEventMap["jolly-tab-context-request"]
  ): void => {
    const session = this.#session;
    const { value, x, y } = event.detail;
    if (session === null || !session.tabs.has(value) || this._tabMenu === null) {
      return;
    }

    this.#tabActions = new TabMenu(
      session.tabs.inWindow(value),
      () => session.toggleWindow(value)
    );
    this._tabMenu.items = this.#tabActions.entries;
    this._tabMenu.openAt(x, y);
  };

  readonly #onTabAction = (
    event: HTMLElementEventMap["jolly-context-action"]
  ): void => {
    this.#tabActions?.run(event.detail.id);
  };

  readonly #onTabWindowAction = (
    event: HTMLElementEventMap["jolly-tab-action"]
  ): void => {
    this.#session?.toggleWindow(event.detail.value);
  };

  readonly #onTabDetach = (
    event: HTMLElementEventMap["jolly-tab-detach"]
  ): void => {
    const { value, ...at } = event.detail;
    this.#session?.detach(value, at);
  };

  readonly #onAssetOpen = (
    event: HTMLElementEventMap["asset-open"]
  ): void => {
    const { assetId, ...options } = event.detail;
    this.#inEye?.stop();
    void this.openAsset(assetId, options);
  };

  readonly #logError = (
    event: StudioErrorEvent
  ): void => {
    this.#fail(event.detail.message);
  };

  #fail(
    message: string
  ): void {
    this.#notifications.notify({
      tone: "error",
      title: message
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "jolly-studio": Studio;
  }
}
