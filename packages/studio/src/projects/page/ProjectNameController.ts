// Import Third-party Dependencies
import {
  css,
  html,
  nothing,
  type ReactiveControllerHost,
  type TemplateResult
} from "lit";
import type { JollyChangeDetail } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/text";
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import { slugProblem } from "../projectSlug.ts";

// CONSTANTS
const kNameHelp = "Names the project's folder and its address.";

export const projectNameStyles = css`
  .refusal {
    margin: 0;
    color: var(--jolly-danger);
  }
`;

export interface ProjectNameStart {
  slug: string;
  taken: readonly string[];
}

export type ProjectNameHost = Pick<ReactiveControllerHost, "requestUpdate">;

export class ProjectNameController {
  readonly #host: ProjectNameHost;
  #slug = "";
  #initial = "";
  #taken: readonly string[] = [];
  #refusal: string | null = null;
  #pending = false;

  constructor(
    host: ProjectNameHost
  ) {
    this.#host = host;
  }

  get slug(): string {
    return this.#slug;
  }

  get refusal(): string | null {
    return this.#refusal;
  }

  get pending(): boolean {
    return this.#pending;
  }

  get problem(): string | null {
    return this.#slug === "" ?
      null :
      slugProblem(this.#slug, this.#taken);
  }

  get ready(): boolean {
    return !this.#pending &&
      this.#slug !== "" &&
      this.#slug !== this.#initial &&
      this.problem === null;
  }

  start(
    start: ProjectNameStart
  ): void {
    this.#slug = start.slug;
    this.#initial = start.slug;
    this.#taken = start.taken;
    this.#refusal = null;
    this.#host.requestUpdate();
  }

  suggest(
    slug: string
  ): void {
    if (this.#slug === "") {
      this.input(slug);
    }
  }

  input(
    value: string
  ): void {
    this.#slug = value.trim();
    this.#refusal = null;
    this.#host.requestUpdate();
  }

  async submit(
    action: (slug: string) => Promise<void>
  ): Promise<boolean> {
    if (!this.ready) {
      return false;
    }

    this.#pending = true;
    this.#host.requestUpdate();
    try {
      await action(this.#slug);

      return true;
    }
    catch (error) {
      this.#refusal = errorMessage(error);

      return false;
    }
    finally {
      this.#pending = false;
      this.#host.requestUpdate();
    }
  }

  field(): TemplateResult {
    return html`
      <jolly-text
        label="Name"
        label-position="top"
        description=${kNameHelp}
        .value=${this.#slug}
        .error=${this.problem}
        ?disabled=${this.#pending}
        @jolly-input=${this.#onInput}
      ></jolly-text>
      ${this.#refusal === null ? nothing : html`
        <p class="refusal" role="alert">${this.#refusal}</p>
      `}
    `;
  }

  readonly #onInput = (
    event: CustomEvent<JollyChangeDetail<string>>
  ): void => {
    this.input(event.detail.value);
  };
}
