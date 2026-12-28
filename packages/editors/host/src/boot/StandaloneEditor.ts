// Import Third-party Dependencies
import type { Runtime } from "@jolly-pixel/backend.three";
import type { RegistrationHandle } from "@jolly-pixel/console";
import { PeerFollow } from "@jolly-pixel/ui/network";

// Import Internal Dependencies
import { BootTrace } from "../mount/BootTrace.ts";
import type {
  EditorContext,
  EditorDefinition,
  EditorHandle
} from "../contract/EditorDefinition.ts";
import { EditorMount } from "../mount/EditorMount.ts";
import type {
  MountedEditor,
  MountRequest
} from "../mount/MountedEditor.ts";
import type {
  MountStandaloneOptions,
  StandaloneMount
} from "./mountStandalone.ts";
import { Placement } from "./Placement.ts";
import { SessionOpener } from "./SessionOpener.ts";
import { archiveConsole } from "../console/namespaces/archive.ts";
import { peerConsole } from "../console/namespaces/peer.ts";
import { runtimeConsole } from "../console/namespaces/runtime.ts";
import type { HostLogger } from "../debug/readDebugLogger.ts";
import {
  EditorLaunch,
  HostMessageLaunchSource,
  InjectedLaunchSource,
  QueryLaunchSource
} from "../launch/index.ts";
import { captureFrames } from "../runtime/captureFrames.ts";
import { snapshotEditor } from "../runtime/snapshotEditor.ts";
import type { EditorRuntime } from "../runtime/EditorRuntime.ts";
import { listenProfilerShortcut } from "../runtime/profilerShortcut.ts";
import { EditorArchives } from "../session/EditorArchives.ts";
import { rememberQueryUsername } from "../session/rememberQueryUsername.ts";
import { PageState } from "../mount/PageState.ts";
import type { ShellChannel } from "../shell/ShellChannel.ts";
import { EditorVisibility } from "../viewport/EditorVisibility.ts";

// CONSTANTS
export const DEBUG_HANDLE = "jollyEditor";

declare global {
  interface Window {
    jollyEditor?: EditorHandle;
  }
}

export type StandaloneMountOptions = Omit<MountStandaloneOptions, "logger">;

export class StandaloneEditor<
  THandle extends EditorHandle
> implements StandaloneMount<THandle> {
  static #registerConsoles(
    context: EditorContext,
    runtime: EditorRuntime | null,
    request: MountRequest
  ): void {
    const { commands, archives, session } = context;
    function own(
      handle: RegistrationHandle
    ): void {
      request.own(() => handle.unregister());
    }

    own(archiveConsole(commands, { archives }));
    own(peerConsole(commands, { peers: session.offline?.peers }));
    if (runtime !== null) {
      own(runtimeConsole(commands, { runtime }));
    }
  }

  readonly definition: EditorDefinition<THandle>;

  readonly #logger: HostLogger;
  readonly #leaving = new AbortController();
  readonly #page = new PageState();
  readonly #mountDefinition: (
    context: EditorContext
  ) => Promise<THandle>;
  #runtime: Promise<EditorRuntime> | null = null;
  #sessions: SessionOpener | null = null;
  #placement: Placement | null = null;
  #mount: EditorMount<THandle> | null = null;
  #debugHandles: readonly string[] = [];

  constructor(
    definition: EditorDefinition<THandle>,
    logger: HostLogger
  ) {
    this.definition = definition;
    this.#logger = logger;

    if (definition.createRuntime === undefined) {
      this.#mountDefinition = (context) => definition.mount(context);

      return;
    }

    const runtime = (async() => definition.createRuntime(
      logger.child({ namespace: "editor.runtime" })
    ))();
    runtime.catch(() => undefined);
    this.#runtime = runtime;
    this.#mountDefinition = async(context) => definition.mount({
      ...context,
      runtime: await runtime
    });
  }

  get handle(): THandle {
    if (this.#mount === null) {
      throw new Error("The standalone editor is not mounted.");
    }

    return this.#mount.current.handle;
  }

  async mount(
    options: StandaloneMountOptions
  ): Promise<StandaloneMount<THandle>> {
    const logger = this.#logger;
    const boot = new BootTrace(
      logger.child({ namespace: "host.boot" }),
      this.#page
    );

    boot.state("booting");
    if (options.dev === true) {
      rememberQueryUsername();
      this.#debugHandles = options.debugHandle === undefined ?
        [DEBUG_HANDLE] :
        [DEBUG_HANDLE, options.debugHandle];
    }
    const queried = new QueryLaunchSource().peek();
    const sessions = new SessionOpener({
      definition: this.definition,
      connect: options.connect,
      queried,
      logger: logger.child({ namespace: "host.session" })
    });
    let placement: Placement | null = null;
    let editorMount: EditorMount<THandle> | null = null;
    try {
      const launch = await boot.step(
        "launch",
        () => this.#readLaunch(options, boot, queried)
      );
      const placed = new Placement(launch, {
        page: this.#page,
        logger
      });
      placement = placed;
      editorMount = new EditorMount({
        sessions,
        mount: (request) => this.#mountOn(placed, request),
        history: placed.history,
        logger,
        onMounted: (mounted) => this.#adopt(placed, mounted)
      });
      await editorMount.start(launch, boot);
      placed.guardUnsaved(editorMount.current.session.assets);
      this.#sessions = sessions;
      this.#placement = placed;
      this.#mount = editorMount;
      this.#followPage();
      this.#followShell(launch.shell, editorMount);

      return this;
    }
    catch (error) {
      boot.fail(error);
      boot.state("failed");
      editorMount?.dispose();
      sessions.dispose();
      placement?.dispose();

      throw error;
    }
  }

  navigate(
    target: string,
    tag: string | null
  ): Promise<void> {
    return this.#mount?.navigate(target, tag) ?? Promise.resolve();
  }

  dispose(): void {
    this.#leaving.abort();
    this.#mount?.dispose();
    this.#mount = null;
    this.#sessions?.dispose();
    this.#sessions = null;
    this.#placement?.dispose();
    this.#placement = null;
    this.#page.dispose();

    const runtime = this.#runtime;
    this.#runtime = null;
    void runtime?.then((created) => created.dispose(), () => undefined);
  }

  async #mountOn(
    placement: Placement,
    request: MountRequest
  ): Promise<THandle> {
    const runtime = await this.#runtime;
    const { launch, session, navigator } = request;
    const archives = new EditorArchives({
      ...this.definition.archive,
      session,
      accepts: this.definition.accepts,
      navigator
    });
    const context: EditorContext = {
      ...placement.context(request, {
        archives,
        profiler: runtime?.profiler ?? null
      }),
      launch,
      session,
      logger: this.#logger.child({ namespace: "editor" }),
      archives
    };
    runtime?.widgets.follow(context.preferences);
    runtime?.energySaving.follow(context.preferences);
    if (runtime !== null) {
      request.own(listenProfilerShortcut(() => runtime.profiler.toggle()));
    }
    StandaloneEditor.#registerConsoles(context, runtime, request);

    return this.#mountDefinition(context);
  }

  #adopt(
    placement: Placement,
    mounted: MountedEditor<THandle>
  ): void {
    placement.rememberOpened(mounted.session);
    for (const name of this.#debugHandles) {
      Object.assign(globalThis, {
        [name]: mounted.handle
      });
    }
  }

  #followPage(): void {
    window.addEventListener("pagehide", (event) => {
      if (event.persisted) {
        this.dispose();
      }
    }, { signal: this.#leaving.signal });
    window.addEventListener("pageshow", (event) => {
      if (event.persisted) {
        location.reload();
      }
    });
  }

  #followShell(
    shell: ShellChannel | null,
    mount: EditorMount<THandle>
  ): void {
    shell?.onVisibility((visible) => {
      EditorVisibility.page.shown = visible;
    }, this.#leaving.signal);
    shell?.onProject(({ runtimeOptions }) => {
      const world = mount.current.handle.runtime?.world;
      if (world !== undefined) {
        world.context.runtimeOptions = runtimeOptions;
        world.invalidate();
      }
    }, this.#leaving.signal);
    shell?.onView((tag) => {
      void mount.navigate(mount.current.launch.target.value, tag)
        .catch(() => undefined);
    }, this.#leaving.signal);
    shell?.onJoinPeer((personId) => {
      PeerFollow.page.join(personId);
    }, this.#leaving.signal);
    shell?.onFollowPeer((personId) => {
      PeerFollow.page.personId = personId;
    }, this.#leaving.signal);
    if (shell !== null) {
      PeerFollow.page.connect(shell);
    }
    function runtime(): Runtime {
      const current = mount.current.handle.runtime;
      if (current === null) {
        throw new Error("This editor has no runtime: it renders nothing.");
      }

      return current;
    }
    shell?.onProfileCapture(
      async(request) => captureFrames(runtime(), request),
      this.#leaving.signal
    );
    shell?.onSnapshot(
      async(request) => snapshotEditor(runtime(), request),
      this.#leaving.signal
    );
  }

  async #readLaunch(
    options: StandaloneMountOptions,
    boot: BootTrace,
    queried: EditorLaunch | undefined
  ): Promise<EditorLaunch> {
    const launch = await EditorLaunch.read(
      [
        new HostMessageLaunchSource({
          origins: options.origins,
          logger: this.#logger.child({ namespace: "host.launch" })
        }),
        ...options.sources ?? [
          new QueryLaunchSource(),
          new InjectedLaunchSource()
        ]
      ],
      boot.logger
    );

    return queried?.target.equals(launch.target) ?
      launch.viewing(queried.tag ?? launch.tag) :
      launch;
  }
}
