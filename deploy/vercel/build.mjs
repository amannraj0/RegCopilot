// Produces .vercel/output (Vercel Build Output API v3): the static app plus one streaming Node function
// that carries the search index. Run after `npm run build`.
import { build } from "esbuild";
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";

const out = ".vercel/output";
const fn = `${out}/functions/api.func`;
rmSync(out, { recursive: true, force: true });
mkdirSync(fn, { recursive: true });
cpSync("dist", `${out}/static`, { recursive: true });

await build({
  entryPoints: ["deploy/vercel/handler.mts"],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  outfile: `${fn}/index.mjs`,
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  logLevel: "warning",
});
for (const d of ["index", "model"]) cpSync(`data/${d}`, `${fn}/data/${d}`, { recursive: true });
mkdirSync(`${fn}/data/eval`, { recursive: true });
cpSync("data/eval/report.json", `${fn}/data/eval/report.json`);
writeFileSync(`${fn}/package.json`, JSON.stringify({ type: "module" }));
writeFileSync(`${fn}/.vc-config.json`, JSON.stringify({
  runtime: "nodejs22.x", handler: "index.mjs", launcherType: "Nodejs", supportsResponseStreaming: true,
  maxDuration: 60, memory: 1024,
}, null, 2));

const security = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Content-Security-Policy": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'",
};
writeFileSync(`${out}/config.json`, JSON.stringify({
  version: 3,
  routes: [
    { src: "/assets/(.*)", headers: { "Cache-Control": "public, max-age=31536000, immutable", ...security }, continue: true },
    { src: "/(.*)", headers: security, continue: true },
    { handle: "filesystem" },
    { src: "/api/(.*)", dest: "/api?__path=$1" },
    { src: "/(.*)", dest: "/index.html" },
  ],
}, null, 2));
console.log("Vercel output ready in .vercel/output");
