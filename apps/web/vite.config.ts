import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type Plugin } from "vite";

const apiPort = Number(process.env.API_PORT ?? 3001);
// The API only accepts APP_ORIGIN (CSRF check), so the dev server must really listen on WEB_PORT: strictPort fails loudly
// instead of drifting to another port.
const webPort = Number(process.env.WEB_PORT ?? 5173);

// Response headers every page carries (DEC-014); the reverse proxy sets the same ones in production.
const securityHeaders = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy": "frame-ancestors 'none'",
  "Referrer-Policy": "same-origin",
};

/** Sets the headers in a first middleware, so the HTML the React Router plugin answers carries them too. */
const securityHeadersPlugin = (): Plugin => {
  const apply = (_req: unknown, res: { setHeader(k: string, v: string): void }, next: () => void) => {
    for (const [k, v] of Object.entries(securityHeaders)) res.setHeader(k, v);
    next();
  };
  return {
    name: "security-headers",
    configureServer: (server) => void server.middlewares.use(apply),
    configurePreviewServer: (server) => void server.middlewares.use(apply),
  };
};

export default defineConfig({
  plugins: [securityHeadersPlugin(), tailwindcss(), reactRouter()],
  server: {
    host: "127.0.0.1",
    port: webPort,
    strictPort: true,
    headers: securityHeaders,
    // /api is proxied to the API process; the browser's Origin header is forwarded untouched (DEC-014).
    proxy: { "/api": { target: `http://127.0.0.1:${apiPort}`, changeOrigin: false } },
  },
  preview: { headers: securityHeaders },
});
