// Import Third-party Dependencies
import { registerIcon } from "@jolly-pixel/ui";

// Import Internal Dependencies
import "./archiveIcon.ts";

registerIcon("folder", `
  <path d="M6 15 a3 3 0 0 1 3 -3 H23 L28 17 H55 a3 3 0 0 1 3 3 V52 a3 3 0 0 1 -3 3 H9 a3 3 0 0 1 -3 -3 Z" fill="#2b1d16" stroke="#2b1d16" stroke-width="5" stroke-linejoin="round" />
  <rect x="6" y="25" width="52" height="30" rx="3" fill="#2b1d16" stroke="#2b1d16" stroke-width="5" stroke-linejoin="round" />
  <path d="M6 15 a3 3 0 0 1 3 -3 H23 L28 17 H55 a3 3 0 0 1 3 3 V52 a3 3 0 0 1 -3 3 H9 a3 3 0 0 1 -3 -3 Z" fill="#e39a1b" />
  <rect x="6" y="25" width="52" height="30" rx="3" fill="#ffc93c" />
`, { viewBox: "0 0 64 64" });

registerIcon("new-folder", `
  <g transform="translate(1 1) scale(.8)">
    <path d="M6 15 a3 3 0 0 1 3 -3 H23 L28 17 H55 a3 3 0 0 1 3 3 V52 a3 3 0 0 1 -3 3 H9 a3 3 0 0 1 -3 -3 Z" fill="#2b1d16" stroke="#2b1d16" stroke-width="5" stroke-linejoin="round" />
    <rect x="6" y="25" width="52" height="30" rx="3" fill="#2b1d16" stroke="#2b1d16" stroke-width="5" stroke-linejoin="round" />
    <path d="M6 15 a3 3 0 0 1 3 -3 H23 L28 17 H55 a3 3 0 0 1 3 3 V52 a3 3 0 0 1 -3 3 H9 a3 3 0 0 1 -3 -3 Z" fill="#e39a1b" />
    <rect x="6" y="25" width="52" height="30" rx="3" fill="#ffc93c" />
  </g>
  <rect x="38" y="38" width="22" height="22" rx="5" fill="#2b1d16" stroke="#2b1d16" stroke-width="5" stroke-linejoin="round" />
  <rect x="38" y="38" width="22" height="22" rx="5" fill="#4cc35b" />
  <path d="M49 43 V55 M43 49 H55" stroke="#ffffff" stroke-width="3.6" stroke-linecap="round" />
`, { viewBox: "0 0 64 64" });

registerIcon("pencil", `
  <path
    class="tone-wash"
    d="M4 20l1-4L16 5l3 3L8 19l-4 1Z"
  />
  <path
    class="tone-ink"
    d="M4 20l1-4L16 5l3 3L8 19l-4 1ZM14 7l3 3"
    stroke="currentColor"
    stroke-width="2"
    stroke-linejoin="round"
    fill="none"
  />
`);

registerIcon("trash", `
  <path
    class="tone-wash"
    d="M6 7h12l-1 13H7L6 7Z"
  />
  <path
    class="tone-ink"
    d="M4 7h16M9 7V4h6v3M10 11v6M14 11v6"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    fill="none"
  />
`);

registerIcon("zoom-in", `
  <path
    class="tone-ink"
    d="M15.5 15.5 20 20M10.5 7.5v6M7.5 10.5h6"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    fill="none"
  />
  <circle class="tone-ink" cx="10.5" cy="10.5" r="6.5" stroke="currentColor" stroke-width="2" fill="none" />
`);

registerIcon("zoom-out", `
  <path
    class="tone-ink"
    d="M15.5 15.5 20 20M7.5 10.5h6"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    fill="none"
  />
  <circle class="tone-ink" cx="10.5" cy="10.5" r="6.5" stroke="currentColor" stroke-width="2" fill="none" />
`);

registerIcon("share", `
  <path
    class="tone-ink"
    d="M10.5 13.5a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1"
    stroke="currentColor"
    stroke-width="2.4"
    stroke-linecap="round"
    fill="none"
  />
  <path
    class="tone-ink"
    d="M13.5 10.5a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"
    stroke="currentColor"
    stroke-width="2.4"
    stroke-linecap="round"
    fill="none"
  />
`);

registerIcon("users", `
  <path
    class="tone-wash"
    d="M9 4.5a3.5 3.5 0 1 1 0 7a3.5 3.5 0 0 1 0-7ZM3 20a6 6 0 0 1 12 0Z"
  />
  <path
    class="tone-ink"
    d="M9 4.5a3.5 3.5 0 1 1 0 7a3.5 3.5 0 0 1 0-7ZM3 20a6 6 0 0 1 12 0ZM15.5 4.6a3.5 3.5 0 0 1 0 6.8M17.5 14.3A6 6 0 0 1 21 20"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    fill="none"
  />
`);

registerIcon("users-off", `
  <path
    class="tone-wash"
    d="M9 4.5a3.5 3.5 0 1 1 0 7a3.5 3.5 0 0 1 0-7ZM3 20a6 6 0 0 1 12 0Z"
  />
  <path
    class="tone-ink"
    d="M9 4.5a3.5 3.5 0 1 1 0 7a3.5 3.5 0 0 1 0-7ZM3 20a6 6 0 0 1 12 0ZM4 3l17 18"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    fill="none"
  />
`);

registerIcon("crown", `
  <path
    class="tone-ink"
    d="M3 7l5 5 4-7 4 7 5-5-2 12H5L3 7Z"
    fill="currentColor"
    stroke="currentColor"
    stroke-width="2"
    stroke-linejoin="round"
  />
`);

registerIcon("file", `
  <path d="M14 5 H39 L51 17 V59 H14 Z" fill="#2b1d16" stroke="#2b1d16" stroke-width="5" stroke-linejoin="round" />
  <path d="M14 5 H39 L51 17 V59 H14 Z" fill="#8fd8ff" />
  <path d="M39 5 V17 H51 Z" fill="#d6f1ff" />
  <path d="M21 28 H43 M21 37 H43 M21 46 H35" stroke="#3f8fc0" stroke-width="3.5" stroke-linecap="round" />
`, { viewBox: "0 0 64 64" });

registerIcon("home", `
  <path
    class="tone-wash"
    d="M5 11v9h5v-6h4v6h5v-9"
  />
  <path
    class="tone-ink"
    d="M3 12l9-8 9 8M5 11v9h5v-6h4v6h5v-9"
    stroke="currentColor"
    stroke-width="2"
    stroke-linejoin="round"
    stroke-linecap="round"
    fill="none"
  />
`);

registerIcon("sign-out", `
  <path
    class="tone-wash"
    d="M4 4h8v16H4Z"
  />
  <path
    class="tone-ink"
    d="M12 4H4v16h8M10 12h10M16 8l4 4-4 4"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    fill="none"
  />
`);

registerIcon("export", `
  <path
    class="tone-wash"
    d="M4 15v5h16v-5"
  />
  <path
    class="tone-ink"
    d="M12 4v11M7 10l5 5 5-5M4 15v5h16v-5"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    fill="none"
  />
`, { tone: "sky" });

registerIcon("replace", `
  <path
    class="tone-wash"
    d="M4 15v5h16v-5"
  />
  <path
    class="tone-ink"
    d="M12 15V4M7 9l5-5 5 5M4 15v5h16v-5"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    fill="none"
  />
`, { tone: "sky" });

registerIcon("all-kinds", `
  <g fill="#2b1d16" stroke="#2b1d16" stroke-width="5" stroke-linejoin="round">
    <rect x="7" y="7" width="22" height="22" rx="5" />
    <rect x="35" y="7" width="22" height="22" rx="5" />
    <rect x="7" y="35" width="22" height="22" rx="5" />
    <rect x="35" y="35" width="22" height="22" rx="5" />
  </g>
  <rect x="7" y="7" width="22" height="22" rx="5" fill="#ff8a65" />
  <rect x="35" y="7" width="22" height="22" rx="5" fill="#ffc93c" />
  <rect x="7" y="35" width="22" height="22" rx="5" fill="#8fd8ff" />
  <rect x="35" y="35" width="22" height="22" rx="5" fill="#c79bff" />
`, { viewBox: "0 0 64 64" });

registerIcon("settings", `
  <path
    class="tone-wash"
    d="M9.7 5.18L9.82 2.24L14.18 2.24L14.3 5.18L16.76 6.6L19.36 5.23L21.54 9.01L19.06 10.58L19.06 13.42L21.54 14.99L19.36 18.77L16.76 17.4L14.3 18.82L14.18 21.76L9.82 21.76L9.7 18.82L7.24 17.4L4.64 18.77L2.46 14.99L4.94 13.42L4.94 10.58L2.46 9.01L4.64 5.23L7.24 6.6ZM15 12a3 3 0 1 0 -6 0a3 3 0 1 0 6 0Z"
    fill-rule="evenodd"
  />
  <path
    class="tone-ink"
    d="M9.7 5.18L9.82 2.24L14.18 2.24L14.3 5.18L16.76 6.6L19.36 5.23L21.54 9.01L19.06 10.58L19.06 13.42L21.54 14.99L19.36 18.77L16.76 17.4L14.3 18.82L14.18 21.76L9.82 21.76L9.7 18.82L7.24 17.4L4.64 18.77L2.46 14.99L4.94 13.42L4.94 10.58L2.46 9.01L4.64 5.23L7.24 6.6ZM15 12a3 3 0 1 0 -6 0a3 3 0 1 0 6 0Z"
    stroke="currentColor"
    stroke-width="2"
    stroke-linejoin="round"
    fill="none"
  />
`);

registerIcon("play", `
  <path d="M23 14.5 Q18 11.5 18 17.5 V46.5 Q18 52.5 23 49.5 L49 35 Q54 32 49 29 Z" fill="#2b1d16" stroke="#2b1d16" stroke-width="7" stroke-linejoin="round" />
  <path d="M23 14.5 Q18 11.5 18 17.5 V46.5 Q18 52.5 23 49.5 L49 35 Q54 32 49 29 Z" fill="#4cc35b" />
  <path d="M24 22 V31" stroke="#a8ecb1" stroke-width="3.5" stroke-linecap="round" />
`, { viewBox: "0 0 64 64" });

registerIcon("user", `
  <path
    class="tone-wash"
    d="M12 3a9 9 0 1 1 0 18a9 9 0 0 1 0-18Z"
  />
  <path
    class="tone-ink"
    d="M12 3a9 9 0 1 1 0 18a9 9 0 0 1 0-18ZM12 7a3 3 0 1 1 0 6a3 3 0 0 1 0-6ZM6.4 18.4a7 7 0 0 1 11.2 0"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    fill="none"
  />
`);

registerIcon("palette", `
  <path
    class="tone-wash"
    d="M12 3a9 9 0 1 0 0 18c1.4 0 2-.9 2-1.9 0-1.2-1-1.6-1-2.6s.8-1.5 1.8-1.5H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3Z"
  />
  <path
    class="tone-ink"
    d="M12 3a9 9 0 1 0 0 18c1.4 0 2-.9 2-1.9 0-1.2-1-1.6-1-2.6s.8-1.5 1.8-1.5H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3Z"
    stroke="currentColor"
    stroke-width="2"
    stroke-linejoin="round"
    fill="none"
  />
  <circle class="tone-ink" cx="7.5" cy="11" r="1.75" fill="currentColor" />
  <circle class="tone-ink" cx="11" cy="7.5" r="1.75" fill="currentColor" />
  <circle class="tone-ink" cx="15.5" cy="8.5" r="1.75" fill="currentColor" />
`);

registerIcon("camera", `
  <path
    class="tone-wash"
    d="M5 7h8a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z"
  />
  <path
    class="tone-ink"
    d="M5 7h8a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2ZM15 10.5l6-3.5v10l-6-3.5"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    fill="none"
  />
`);

registerIcon("key", `
  <path
    class="tone-wash"
    d="M8 10.5a4.5 4.5 0 1 1 0 9a4.5 4.5 0 0 1 0-9Z"
  />
  <path
    class="tone-ink"
    d="M8 10.5a4.5 4.5 0 1 1 0 9a4.5 4.5 0 0 1 0-9ZM11.2 11.8L20 3M16.5 6.5l3 3M13.5 9.5l2 2"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    fill="none"
  />
`);

registerIcon("shield", `
  <path
    class="tone-wash"
    d="M12 3v18c-4.6-1-8-4.5-8-9V6Z"
  />
  <path
    class="tone-ink"
    d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6ZM12 3v18"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    fill="none"
  />
`);

registerIcon("history", `
  <path
    class="tone-wash"
    d="M12 4a8 8 0 1 1 0 16a8 8 0 0 1 0-16Z"
  />
  <path
    class="tone-ink"
    d="M4 12a8 8 0 1 0 2.34-5.66L4 8.5M4 4v4.5h4.5M12 8v4.5l3 2"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    fill="none"
  />
`);

registerIcon("book", `
  <path
    class="tone-wash"
    d="M4 5.5C6.5 4.5 9.5 4.5 12 6.5V20C9.5 18 6.5 18 4 19Z"
  />
  <path
    class="tone-ink"
    d="M12 6.5C9.5 4.5 6.5 4.5 4 5.5V19C6.5 18 9.5 18 12 20M12 6.5C14.5 4.5 17.5 4.5 20 5.5V19C17.5 18 14.5 18 12 20M12 6.5V20"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    fill="none"
  />
`, { tone: "amber" });

registerIcon("chat", `
  <path
    class="tone-wash"
    d="M3 4h12v9H8l-5 3.5Z"
  />
  <path
    class="tone-ink"
    d="M3 4h12v9H8l-5 3.5ZM18 9h3v8h-2v3l-3.5-3H11v-2"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    fill="none"
  />
`, { tone: "violet" });

registerIcon("send", `
  <path
    class="tone-wash"
    d="M4 4.5 20 12 4 19.5 6.5 12Z"
  />
  <path
    class="tone-ink"
    d="M4 4.5 20 12 4 19.5 6.5 12ZM6.5 12H12"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    fill="none"
  />
`);

registerIcon("web", `
  <path
    class="tone-wash"
    d="M12 3a9 9 0 1 1 0 18a9 9 0 0 1 0-18Z"
  />
  <path
    class="tone-ink"
    d="M12 3a9 9 0 1 1 0 18a9 9 0 0 1 0-18ZM3 12h18M12 3c-2.5 2.5-3.5 5.5-3.5 9s1 6.5 3.5 9M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    fill="none"
  />
`, { tone: "sky" });

registerIcon("desktop", `
  <path
    class="tone-wash"
    d="M3 4h18v12H3Z"
  />
  <path
    class="tone-ink"
    d="M3 4h18v12H3ZM9 20h6M12 16v4"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    fill="none"
  />
`, { tone: "violet" });

registerIcon("mobile", `
  <path
    class="tone-wash"
    d="M7 3h10v18H7Z"
  />
  <path
    class="tone-ink"
    d="M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM11 18h2"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    fill="none"
  />
`, { tone: "lime" });

registerIcon("bug", `
  <path
    class="tone-wash"
    d="M12 7a5 5 0 0 1 5 5v3a5 5 0 0 1-10 0v-3a5 5 0 0 1 5-5Z"
  />
  <path
    class="tone-ink"
    d="M12 7a5 5 0 0 1 5 5v3a5 5 0 0 1-10 0v-3a5 5 0 0 1 5-5ZM9 7.5a3 3 0 0 1 6 0M12 11v9M7 13H3M17 13h4M7.5 9.5L4.5 7M16.5 9.5l3-2.5M7.5 17.5L4.5 20M16.5 17.5l3 2.5"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    fill="none"
  />
`);

registerIcon("brand-youtube", `
  <path d="M9.545 15.568V8.432L15.818 12Z" fill="#ffffff" />
  <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" fill="#ff0000" />
`);

registerIcon("brand-x", `
  <path d="M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z" fill="currentColor" />
`);

registerIcon("brand-github", `
  <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" fill="currentColor" />
`);

registerIcon("brand-discord", `
  <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z" fill="#5865f2" />
`);

registerIcon("brand-itch", `
  <path d="M3.13 1.338C2.08 1.96.02 4.328 0 4.95v1.03c0 1.303 1.22 2.45 2.325 2.45 1.33 0 2.436-1.102 2.436-2.41 0 1.308 1.07 2.41 2.4 2.41 1.328 0 2.362-1.102 2.362-2.41 0 1.308 1.137 2.41 2.466 2.41h.024c1.33 0 2.466-1.102 2.466-2.41 0 1.308 1.034 2.41 2.363 2.41 1.33 0 2.4-1.102 2.4-2.41 0 1.308 1.106 2.41 2.435 2.41C22.78 8.43 24 7.282 24 5.98V4.95c-.02-.62-2.082-2.99-3.13-3.612-3.253-.114-5.508-.134-8.87-.133-3.362 0-7.945.053-8.87.133zm6.376 6.477a2.74 2.74 0 0 1-.468.602c-.5.49-1.19.795-1.947.795a2.786 2.786 0 0 1-1.95-.795c-.182-.178-.32-.37-.446-.59-.127.222-.303.412-.486.59a2.788 2.788 0 0 1-1.95.795c-.092 0-.187-.025-.264-.052-.107 1.113-.152 2.176-.168 2.95v.005l-.006 1.167c.02 2.334-.23 7.564 1.03 8.85 1.952.454 5.545.662 9.15.663 3.605 0 7.198-.21 9.15-.664 1.26-1.284 1.01-6.514 1.03-8.848l-.006-1.167v-.004c-.016-.775-.06-1.838-.168-2.95-.077.026-.172.052-.263.052a2.788 2.788 0 0 1-1.95-.795c-.184-.178-.36-.368-.486-.59-.127.22-.265.412-.447.59a2.786 2.786 0 0 1-1.95.794c-.76 0-1.446-.303-1.948-.793a2.74 2.74 0 0 1-.468-.602 2.738 2.738 0 0 1-.463.602 2.787 2.787 0 0 1-1.95.794h-.16a2.787 2.787 0 0 1-1.95-.793 2.738 2.738 0 0 1-.464-.602zm-2.004 2.59v.002c.795.002 1.5 0 2.373.953.687-.072 1.406-.108 2.125-.107.72 0 1.438.035 2.125.107.873-.953 1.578-.95 2.372-.953.376 0 1.876 0 2.92 2.934l1.123 4.028c.832 2.995-.266 3.068-1.636 3.07-2.03-.075-3.156-1.55-3.156-3.025-1.124.184-2.436.276-3.748.277-1.312 0-2.624-.093-3.748-.277 0 1.475-1.125 2.95-3.156 3.026-1.37-.004-2.468-.077-1.636-3.072l1.122-4.027c1.045-2.934 2.545-2.934 2.92-2.934zM12 12.714c-.002.002-2.14 1.964-2.523 2.662l1.4-.056v1.22c0 .056.56.033 1.123.007.562.026 1.124.05 1.124-.008v-1.22l1.4.055C14.138 14.677 12 12.713 12 12.713z" fill="#fa5c5c" />
`);

registerIcon("brand-bluesky", `
  <path d="M5.202 2.857C7.954 4.922 10.913 9.11 12 11.358c1.087-2.247 4.046-6.436 6.798-8.501C20.783 1.366 24 .213 24 3.883c0 .732-.42 6.156-.667 7.037-.856 3.061-3.978 3.842-6.755 3.37 4.854.826 6.089 3.562 3.422 6.299-5.065 5.196-7.28-1.304-7.847-2.97-.104-.305-.152-.448-.153-.327 0-.121-.05.022-.153.327-.568 1.666-2.782 8.166-7.847 2.97-2.667-2.737-1.432-5.473 3.422-6.3-2.777.473-5.899-.308-6.755-3.369C.42 10.04 0 4.615 0 3.883c0-3.67 3.217-2.517 5.202-1.026" fill="#1185fe" />
`);

registerIcon("brand-twitch", `
  <path d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z" fill="#9146ff" />
`);

registerIcon("brand-reddit", `
  <path d="M12 0C5.373 0 0 5.373 0 12c0 3.314 1.343 6.314 3.515 8.485l-2.286 2.286C.775 23.225 1.097 24 1.738 24H12c6.627 0 12-5.373 12-12S18.627 0 12 0Zm4.388 3.199c1.104 0 1.999.895 1.999 1.999 0 1.105-.895 2-1.999 2-.946 0-1.739-.657-1.947-1.539v.002c-1.147.162-2.032 1.15-2.032 2.341v.007c1.776.067 3.4.567 4.686 1.363.473-.363 1.064-.58 1.707-.58 1.547 0 2.802 1.254 2.802 2.802 0 1.117-.655 2.081-1.601 2.531-.088 3.256-3.637 5.876-7.997 5.876-4.361 0-7.905-2.617-7.998-5.87-.954-.447-1.614-1.415-1.614-2.538 0-1.548 1.255-2.802 2.803-2.802.645 0 1.239.218 1.712.585 1.275-.79 2.881-1.291 4.64-1.365v-.01c0-1.663 1.263-3.034 2.88-3.207.188-.911.993-1.595 1.959-1.595Zm-8.085 8.376c-.784 0-1.459.78-1.506 1.797-.047 1.016.64 1.429 1.426 1.429.786 0 1.371-.369 1.418-1.385.047-1.017-.553-1.841-1.338-1.841Zm7.406 0c-.786 0-1.385.824-1.338 1.841.047 1.017.634 1.385 1.418 1.385.785 0 1.473-.413 1.426-1.429-.046-1.017-.721-1.797-1.506-1.797Zm-3.703 4.013c-.974 0-1.907.048-2.77.135-.147.015-.241.168-.183.305.483 1.154 1.622 1.964 2.953 1.964 1.33 0 2.47-.81 2.953-1.964.057-.137-.037-.29-.184-.305-.863-.087-1.795-.135-2.769-.135Z" fill="#ff4500" />
`);

registerIcon("brand-steam", `
  <path d="M11.979 0C5.678 0 .511 4.86.022 11.037l6.432 2.658c.545-.371 1.203-.59 1.912-.59.063 0 .125.004.188.006l2.861-4.142V8.91c0-2.495 2.028-4.524 4.524-4.524 2.494 0 4.524 2.031 4.524 4.527s-2.03 4.525-4.524 4.525h-.105l-4.076 2.911c0 .052.004.105.004.159 0 1.875-1.515 3.396-3.39 3.396-1.635 0-3.016-1.173-3.331-2.727L.436 15.27C1.862 20.307 6.486 24 11.979 24c6.627 0 11.999-5.373 11.999-12S18.605 0 11.979 0zM7.54 18.21l-1.473-.61c.262.543.714.999 1.314 1.25 1.297.539 2.793-.076 3.332-1.375.263-.63.264-1.319.005-1.949s-.75-1.121-1.377-1.383c-.624-.26-1.29-.249-1.878-.03l1.523.63c.956.4 1.409 1.5 1.009 2.455-.397.957-1.497 1.41-2.454 1.012H7.54zm11.415-9.303c0-1.662-1.353-3.015-3.015-3.015-1.665 0-3.015 1.353-3.015 3.015 0 1.665 1.35 3.015 3.015 3.015 1.663 0 3.015-1.35 3.015-3.015zm-5.273-.005c0-1.252 1.013-2.266 2.265-2.266 1.249 0 2.266 1.014 2.266 2.266 0 1.251-1.017 2.265-2.266 2.265-1.253 0-2.265-1.014-2.265-2.265z" fill="currentColor" />
`);
