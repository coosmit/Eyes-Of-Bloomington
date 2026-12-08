import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const { CODESPACE_NAME, GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN } = process.env;

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  define: {
    __BUILD_TIMESTAMP__: JSON.stringify(new Date().toISOString()),
  },
  server: {
    host: '127.0.0.1',
    allowedHosts: CODESPACE_NAME && GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN
      ? [`${CODESPACE_NAME}-3000.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}`]
      : [],
  },
  test: {
    globals: true,
    environment: 'jsdom',
  },
})
