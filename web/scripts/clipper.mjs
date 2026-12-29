import { readFile, writeFile, mkdir } from "node:fs/promises";
import { zipSync } from "fflate";
const files = {};
for (const name of ["manifest.json", "popup.js", "popup.html"])
  files[name] = await readFile("extension/" + name);
await mkdir("public", { recursive: true });
await writeFile("public/careeros-clipper.zip", zipSync(files));
