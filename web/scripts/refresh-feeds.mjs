// Generate an optional public job snapshot for the demo or Spring deployment.
import { DatabaseSync } from "node:sqlite";
import { mkdir, writeFile, rename } from "node:fs/promises";
import { listings } from "../worker/portals.js";
const db = new DatabaseSync("boards.sqlite");
db.exec(
  "CREATE TABLE IF NOT EXISTS career_feed(source TEXT PRIMARY KEY,checked TEXT NOT NULL,listings TEXT NOT NULL);CREATE TABLE IF NOT EXISTS feed_poll(source TEXT PRIMARY KEY,until_ms INTEGER NOT NULL)",
);
const result = await listings({
  prepare: (sql) => ({
    bind: (...args) => ({
      first: () => db.prepare(sql).get(...args),
      run: () => db.prepare(sql).run(...args),
    }),
    first: () => db.prepare(sql).get(),
  }),
});
db.close();
if (!result.jobs.length)
  throw Error("No openings returned. Kept previous snapshot.");
await mkdir("public", { recursive: true });
const path = "public/boards.json";
await writeFile(path + ".tmp", JSON.stringify(result));
await rename(path + ".tmp", path);
console.log(result.jobs.length, "openings");
