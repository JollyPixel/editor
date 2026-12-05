// Import Third-party Dependencies
import { defineConfig } from "vite";
import {
  PresenceOnlyExtension,
  Server
} from "@jolly-pixel/network";
import { createWebSocketNetworkPlugin } from "@jolly-pixel/network/node";
import {
  PORTS,
  prebundleWorkspace
} from "@jolly-pixel/e2e";

const network = new Server();
network.useRoomResolver((roomName) => {
  return {
    extension: new PresenceOnlyExtension(roomName)
  };
});

export default defineConfig({
  root: "examples",
  server: {
    port: PORTS.ui,
    strictPort: true
  },
  preview: {
    port: PORTS.ui,
    strictPort: true
  },
  build: {
    rolldownOptions: {
      output: {
        inlineDynamicImports: true
      }
    }
  },
  plugins: [
    prebundleWorkspace(),
    createWebSocketNetworkPlugin({ server: network })
  ]
});
