// Import Third-party Dependencies
import { Emitter } from "@openally/emitt";
import { errorMessage } from "@jolly-pixel/utils";
import type { StorageAdapter } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { LanternSeen } from "./LanternSeen.ts";
import { TourRun } from "./tour/TourRun.ts";
import { UnknownTourError } from "./tour/errors/UnknownTourError.ts";
import { TourKeys } from "./tour/TourKeys.ts";
import type { Tour } from "./tour/Tour.ts";
import type {
  Welcome,
  WelcomePath
} from "./welcome/Welcome.ts";

export type LanternEvents = {
  change: () => void;
};

export type PresentWelcome = (
  welcome: Welcome,
  signal: AbortSignal
) => Promise<WelcomePath | null>;

export interface LanternOptions {
  storage: StorageAdapter;
  present?: (run: TourRun) => void;
  /**
   * Shows the welcome and resolves the path the user picked, or `null` when
   * they closed it.
   * @default resolves null
   */
  presentWelcome?: PresentWelcome;
  /**
   * Tells the user about a tour that `offer` did not start because offers are
   * muted.
   */
  suggest?: (tour: Tour) => void;
  /**
   * @default document
   */
  page?: Document;
  /**
   * @default console.warn
   */
  warn?: (message: string) => void;
  /**
   * When false, `offer` never starts a tour and `greet` never shows the welcome.
   * @default true
   */
  autoStart?: boolean;
}

export interface LanternStartOptions {
  at?: string;
}

export class Lantern extends Emitter<
  LanternEvents
> implements Iterable<Tour> {
  readonly seen: LanternSeen;
  readonly keys = new TourKeys();

  #autoStart: boolean;
  #tours = new Map<string, Tour>();
  #run: TourRun | null = null;
  #greeting: Welcome | null = null;
  #asking: AbortController | null = null;
  #present: (run: TourRun) => void;
  #presentWelcome: PresentWelcome;
  #suggest: (tour: Tour) => void;
  #page: Document | undefined;
  #warn: (message: string) => void;

  constructor(
    options: LanternOptions
  ) {
    super();

    this.seen = new LanternSeen(options.storage);
    this.#autoStart = options.autoStart ?? true;
    this.#present = options.present ?? (() => undefined);
    this.#presentWelcome = options.presentWelcome ?? ((welcome) => {
      this.#warn(`The welcome "${welcome.id}" has no presentWelcome option to show it`);

      return Promise.resolve(null);
    });
    this.#suggest = options.suggest ?? (() => undefined);
    this.#page = options.page;
    this.#warn = options.warn ?? ((message) => console.warn(message));
  }

  get current(): TourRun | null {
    return this.#run;
  }

  get greeting(): Welcome | null {
    return this.#greeting;
  }

  get size(): number {
    return this.#tours.size;
  }

  register(
    tour: Tour
  ): () => void {
    this.#tours.set(tour.id, tour);
    this.emit("change");

    return () => {
      if (this.#tours.get(tour.id) !== tour) {
        return;
      }

      this.#tours.delete(tour.id);
      if (this.#run?.tour === tour) {
        this.#interrupt();
      }
      this.emit("change");
    };
  }

  greet(
    welcome: Welcome
  ): () => void {
    this.#stopAsking();
    this.#greeting = welcome;
    this.emit("change");
    if (this.#autoStart) {
      const path = this.seen.path(welcome);
      if (path === null) {
        void this.showWelcome();
      }
      else {
        const next = this.#nextUnseen(path.tours);
        if (next !== null) {
          this.offer(next);
        }
      }
    }

    return () => {
      if (this.#greeting !== welcome) {
        return;
      }

      this.#stopAsking();
      this.#greeting = null;
      this.emit("change");
    };
  }

  async showWelcome(): Promise<WelcomePath | null> {
    const welcome = this.#greeting;
    if (welcome === null) {
      return null;
    }

    this.#stopAsking();
    this.#interrupt();
    const asking = new AbortController();
    this.#asking = asking;
    const path = await this.#presentWelcome(welcome, asking.signal).catch(
      (error: unknown) => {
        this.#warn(`The welcome "${welcome.id}" failed to show: ${errorMessage(error)}`);

        return null;
      }
    );
    if (asking.signal.aborted) {
      return null;
    }

    this.#asking = null;
    if (path === null) {
      return null;
    }

    this.seen.choose(welcome, path);
    if (path.tours.length === 0) {
      this.seen.mute();
    }
    else {
      this.seen.unmute();
    }
    this.emit("change");

    const first = this.#nextUnseen(path.tours) ?? path.tours.at(0);
    if (first !== undefined) {
      this.start(first);
    }

    return path;
  }

  reset(): void {
    this.seen.forget(...this.#tours.values());
    this.seen.unmute();
    if (this.#greeting !== null) {
      this.seen.forgetPath(this.#greeting);
    }
    this.emit("change");
  }

  tour(
    id: string
  ): Tour {
    const tour = this.#tours.get(id);
    if (tour === undefined) {
      throw new UnknownTourError(id);
    }

    return tour;
  }

  start(
    tour: Tour,
    options: LanternStartOptions = {}
  ): TourRun {
    this.#interrupt();
    const run = new TourRun(tour, {
      at: options.at,
      page: this.#page,
      warn: this.#warn,
      keys: this.keys,
      followUp: this.#nextInCourse(tour)
    });
    this.#run = run;
    run.on("end", (outcome, followUp) => {
      if (this.#run === run) {
        this.#run = null;
      }
      if (outcome === "interrupted") {
        return;
      }

      this.seen.record(tour);
      this.emit("change");
      if (followUp !== null) {
        this.start(followUp);
      }
    });
    this.#present(run);

    return run;
  }

  offer(
    tour: Tour
  ): TourRun | null {
    if (
      !this.#autoStart ||
      this.#run !== null ||
      this.#tours.get(tour.id) !== tour ||
      this.seen.has(tour) ||
      this.#welcomeUnanswered()
    ) {
      return null;
    }
    if (this.seen.muted) {
      if (!this.seen.suggested(tour)) {
        this.seen.recordSuggestion(tour);
        this.#suggest(tour);
      }

      return null;
    }

    const run = this.start(tour);
    run.on("end", (outcome) => {
      if (outcome === "skipped") {
        this.seen.mute();
      }
    });

    return run;
  }

  dispose(): void {
    this.#stopAsking();
    this.#greeting = null;
    this.#interrupt();
    this.#tours.clear();
    this.removeAllListeners();
  }

  #chosenPath(): WelcomePath | null {
    return this.#greeting === null ? null : this.seen.path(this.#greeting);
  }

  #welcomeUnanswered(): boolean {
    return this.#greeting !== null && this.#chosenPath() === null;
  }

  #nextInCourse(
    tour: Tour
  ): Tour | null {
    const course = this.#chosenPath()?.tours ?? [];
    const index = course.indexOf(tour);

    return index === -1 ? null : this.#nextUnseen(course.slice(index + 1));
  }

  #nextUnseen(
    tours: readonly Tour[]
  ): Tour | null {
    return tours.find((tour) => !this.seen.has(tour)) ?? null;
  }

  #stopAsking(): void {
    this.#asking?.abort();
    this.#asking = null;
  }

  #interrupt(): void {
    const run = this.#run;
    this.#run = null;
    run?.interrupt();
  }

  * [Symbol.iterator](): IterableIterator<Tour> {
    yield* this.#tours.values();
  }
}
