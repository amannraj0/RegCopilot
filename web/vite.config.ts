import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const root = fileURLToPath(new URL(".", import.meta.url));

/** In `npm run dev`, serve /api/* with the real Netlify Function so the app runs against the local index. */
function localApi(): Plugin {
  return {
    name: "regcopilot-local-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith("/api/")) return next();
        try {
          const mod = await server.ssrLoadModule("/../netlify/functions/api.mts");
          const chunks: Buffer[] = [];
          for await (const c of req) chunks.push(c as Buffer);
          const request = new Request(`http://localhost${req.url}`, {
            method: req.method,
            headers: req.headers as Record<string, string>,
            body: ["GET", "HEAD"].includes(req.method ?? "GET") ? undefined : Buffer.concat(chunks),
          });
          const response: Response = await mod.default(request, { ip: req.socket.remoteAddress ?? "local" });
          res.statusCode = response.status;
          response.headers.forEach((v, k) => res.setHeader(k, v));
          if (!response.body) return res.end();
          const reader = response.body.getReader();
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            res.write(value);
          }
          res.end();
        } catch (e) {
          next(e);
        }
      });
    },
  };
}

export default defineConfig({
  root,
  plugins: [react(), tailwind(), localApi()],
  server: { fs: { allow: [".."] } },
  build: { outDir: "../dist", emptyOutDir: true, sourcemap: true, target: "es2022" },
});
