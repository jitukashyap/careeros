import "./clipper.mjs";
import { build } from "esbuild";
import { mkdir, writeFile } from "node:fs/promises";
const { outputFiles } = await build({
  entryPoints: ["src/offline.ts"],
  bundle: true,
  write: false,
  format: "iife",
  platform: "browser",
  minify: true,
  external: ["pdfjs-dist", "pdfjs-dist/*"],
});
const js = outputFiles[0].text.replaceAll("</script", "<\\/script");
await mkdir("public", { recursive: true });
await writeFile(
  "public/careeros-offline.html",
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>CareerOS · Offline</title><style>body{font:16px/1.55 system-ui;color:#1e2a44;margin:auto;max-width:860px;padding:5vw;background:#f5f6ff}textarea,button{display:block;font:inherit;border:1px solid #cdd2ea;border-radius:10px;padding:.7em;margin:6px 0 20px;width:100%;box-sizing:border-box}button{background:#484bce;color:white;cursor:pointer}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}</style><h1>CareerOS · Offline</h1><details><summary>How to use Offline</summary><ol><li>Paste the job description. Edit the detected skills, separating them with commas.</li><li>Paste your resume and choose Compare resume. Check the source lines and missing examples.</li><li>Copy any notes you want to keep, then choose Clear text. This file uses no AI or network connection.</li></ol></details><p>Text stays in this tab. Required skills count three times, core twice and preferred once. Mentions get 40% credit. Check each example for accuracy.</p><label>Job description<textarea id="job" rows="6" maxlength="40000"></textarea></label><label>Skills to check · up to 60, separated by commas<textarea id="terms" maxlength="1600"></textarea></label><label>Resume text<textarea id="cv" rows="8" maxlength="60000"></textarea></label><button id="compare">Compare resume</button><button id="clear">Clear text</button><pre id="report" aria-live="polite"></pre><script>${js}</script></html>`,
);
