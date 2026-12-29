import { readFile, writeFile, cp, mkdir, readdir, rm } from "node:fs/promises";
const root = "dist";
const html = await readFile(root + "/index.html", "utf8");
const assets = {
  "/careeros-clipper.zip": [
    "application/zip",
    await readFile(root + "/careeros-clipper.zip", "base64"),
  ],
  "/select.svg": [
    "image/svg+xml",
    await readFile(root + "/select.svg", "utf8"),
  ],
  "/careeros-offline.html": [
    "text/html; charset=utf-8",
    await readFile(root + "/careeros-offline.html", "utf8"),
  ],
  "/": ["text/html; charset=utf-8", html],
  "/index.html": ["text/html; charset=utf-8", html],
};
for (const file of await readdir(root + "/assets")) {
  const type =
    file.endsWith(".js") || file.endsWith(".mjs")
      ? "application/javascript"
      : file.endsWith(".css")
        ? "text/css"
        : "font/woff2";
  assets["/assets/" + file] = [
    type,
    await readFile(
      root + "/assets/" + file,
      type === "font/woff2" ? "base64" : "utf8",
    ),
  ];
}
const code =
  (await readFile("worker/mail.js", "utf8")) +
  "\n" +
  (await readFile("worker/review.js", "utf8")) +
  "\n" +
  (await readFile("worker/portals.js", "utf8")).replace(
    /^import .*from .*\.js.*$/gm,
    "",
  ) +
  "\n" +
  (await readFile("worker/workspace.js", "utf8")) +
  "\n" +
  (await readFile("worker/index.js", "utf8")).replace(
    /^import .*from .*\.js.*$/gm,
    "",
  );
await mkdir(root + "/server", { recursive: true });
await writeFile(
  root + "/server/index.js",
  code + "\nexport default handler(" + JSON.stringify(assets) + ");\n",
);
await cp(".openai/hosting.json", root + "/.openai/hosting.json", {
  recursive: true,
});
await cp("drizzle", root + "/drizzle", { recursive: true });
await rm(root + "/assets", { recursive: true });
await rm(root + "/index.html");

await rm(root + "/careeros-offline.html");
await rm(root + "/select.svg");
await rm(root + "/careeros-clipper.zip");
