// Import Third-party Dependencies
import { css } from "lit";

export const gatePageStyles = css`
  :host {
    --gate-font:
      system-ui, -apple-system, "Segoe UI", roboto, "Helvetica Neue", arial,
      sans-serif;
    --gate-backdrop: #17181c;
    --gate-glow: #2a2c33;
    --gate-grid: rgb(255 255 255 / 3.5%);
    --gate-blue: #3b78d8;
    --gate-orange: #e0461f;
    --gate-green: #7cc242;
    --gate-mark-ink: var(--gate-backdrop);
    --gate-line: color-mix(in oklab, var(--jolly-ink) 16%, transparent);
    --gate-line-strong: color-mix(in oklab, var(--jolly-ink) 28%, transparent);
    --gate-soft: color-mix(in oklab, var(--jolly-text) 45%, var(--jolly-text-muted));
    --gate-faint: color-mix(in oklab, var(--jolly-text-muted) 70%, transparent);
    --gate-radius: 12px;
    --gate-stack: clamp(20px, 4vmin, 30px);

    box-sizing: border-box;
    display: grid;
    place-items: center;
    min-height: 100vh;
    padding: var(--jolly-space-6);
    background-color: var(--gate-backdrop);
    background-image:
      linear-gradient(var(--gate-grid) 1px, transparent 1px),
      linear-gradient(90deg, var(--gate-grid) 1px, transparent 1px),
      radial-gradient(
        60% 55% at 50% 42%,
        var(--gate-glow) 0,
        var(--gate-backdrop) 70%
      );
    background-position: center;
    background-size:
      48px 48px,
      48px 48px,
      100% 100%;
    color: var(--jolly-text);
    font-family: var(--gate-font);
    -webkit-font-smoothing: antialiased;
  }

  * {
    box-sizing: border-box;
  }

  main {
    width: 100%;
    max-width: 560px;
    text-align: center;
  }

  .logo {
    display: block;
    width: clamp(76px, 16vmin, 112px);
    height: auto;
    margin: 0 auto;
    filter: drop-shadow(0 18px 28px rgb(0 0 0 / 45%));
    animation: float 6s ease-in-out infinite;
  }

  .tag {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    margin-top: clamp(18px, 4vmin, 30px);
    padding: 7px 14px;
    border: 1px solid var(--gate-line);
    border-radius: 999px;
    background: color-mix(in oklab, var(--jolly-ink) 4%, transparent);
    color: var(--gate-soft);
    font-size: 0.78rem;
    font-weight: 600;
    letter-spacing: 0.14em;
    text-transform: uppercase;
  }

  .dots {
    display: inline-flex;
    gap: 5px;
  }

  .dots i {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    animation: pulse 1.5s ease-in-out infinite;
  }

  .dots i:nth-child(1) {
    background: var(--gate-blue);
  }

  .dots i:nth-child(2) {
    background: var(--gate-orange);
    animation-delay: 0.2s;
  }

  .dots i:nth-child(3) {
    background: var(--gate-green);
    animation-delay: 0.4s;
  }

  h1 {
    margin: clamp(14px, 3vmin, 20px) 0 0;
    font-size: clamp(1.8rem, 6vmin, 2.8rem);
    font-weight: 800;
    line-height: 1.08;
    letter-spacing: -0.02em;
    text-wrap: balance;
  }

  p {
    max-width: 30em;
    margin: clamp(12px, 2.4vmin, 18px) auto 0;
    color: var(--jolly-text-muted);
    font-size: clamp(1rem, 2.6vmin, 1.14rem);
    line-height: 1.6;
    text-wrap: pretty;
  }

  .choices,
  form {
    display: grid;
    gap: 10px;
    max-width: 340px;
    margin: var(--gate-stack) auto 0;
  }

  .choice {
    display: flex;
    align-items: center;
    gap: var(--jolly-space-3);
    padding: var(--jolly-space-3) var(--jolly-space-4);
    border: 1px solid var(--gate-line);
    border-radius: var(--gate-radius);
    background: var(--jolly-control-bg);
    color: var(--jolly-text);
    font-size: 0.98rem;
    font-weight: 600;
    text-align: left;
    text-decoration: none;
  }

  .choice.plain {
    justify-content: center;
    text-align: center;
  }

  .choice:hover {
    border-color: var(--gate-line-strong);
    background: var(--jolly-control-bg-hover);
  }

  .choice:focus-visible {
    border-color: var(--gate-line-strong);
    background: var(--jolly-control-bg-focus);
    outline: none;
  }

  .mark {
    display: grid;
    flex: none;
    place-items: center;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: var(--gate-soft);
    color: var(--gate-mark-ink);
    font-size: 0.8rem;
    font-weight: 800;
  }

  .mark[data-tone="github"] {
    background: var(--gate-blue);
  }

  .mark[data-tone="google"] {
    background: var(--gate-green);
  }

  .mark[data-tone="local"] {
    background: var(--gate-orange);
  }

  .or {
    display: flex;
    align-items: center;
    gap: var(--jolly-space-3);
    margin: 6px 0;
    color: var(--gate-faint);
    font-size: 0.72rem;
    letter-spacing: 0.14em;
    text-transform: uppercase;
  }

  .or::before,
  .or::after {
    content: "";
    flex: 1;
    height: 1px;
    background: var(--jolly-divider);
  }

  .note {
    margin-top: clamp(16px, 3vmin, 22px);
    color: var(--gate-faint);
    font-size: 0.88rem;
  }

  label {
    color: var(--gate-soft);
    font-size: 0.9rem;
  }

  input {
    width: 100%;
    padding: var(--jolly-space-3) 14px;
    border: 1px solid var(--gate-line);
    border-radius: var(--gate-radius);
    background: rgb(0 0 0 / 25%);
    color: var(--jolly-text);
    font: inherit;
  }

  input:focus-visible {
    border-color: var(--jolly-focus-ring);
    outline: none;
  }

  jolly-button {
    --jolly-accent-fill: var(--gate-orange);
    --jolly-control-height: 46px;
    --jolly-radius-sm: var(--gate-radius);
    --jolly-font-family: var(--gate-font);
    --jolly-font-size: 0.98rem;

    width: 100%;
    margin-top: var(--jolly-space-1);
    font-weight: 600;
  }

  .error {
    margin: 0;
    color: var(--jolly-danger);
    font-size: 0.9rem;
  }

  footer {
    margin-top: clamp(26px, 5vmin, 40px);
    color: var(--gate-faint);
    font-size: 0.82rem;
    letter-spacing: 0.04em;
  }

  footer a {
    color: var(--jolly-text-muted);
    text-decoration: none;
  }

  footer a::before {
    content: "·";
    display: inline-block;
    margin: 0 var(--jolly-space-2);
    color: var(--gate-faint);
  }

  footer a:hover,
  footer a:focus-visible {
    color: var(--jolly-text);
    text-decoration: underline;
    outline: none;
  }

  @keyframes float {
    0%,
    100% {
      transform: translateY(0);
    }

    50% {
      transform: translateY(-8px);
    }
  }

  @keyframes pulse {
    0%,
    100% {
      opacity: 0.35;
      transform: scale(0.85);
    }

    50% {
      opacity: 1;
      transform: scale(1);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .logo,
    .dots i {
      animation: none;
    }

    .dots i {
      opacity: 1;
    }
  }

  @media (height <= 700px) {
    .logo {
      width: 64px;
    }

    .tag {
      margin-top: var(--jolly-space-3);
    }

    .choices,
    form {
      margin-top: var(--jolly-space-4);
    }

    footer {
      margin-top: var(--jolly-space-4);
    }
  }
`;
