import type { Catalog } from "./jobs";
let cache: Promise<Catalog> | undefined,
  ts = 0;
export function feed(refresh = false) {
  if (refresh || !cache || Date.now() - ts > 3600000) {
    ts = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 34000);
    cache = fetch("/sync/discover", {
      cache: "no-store",
      redirect: "error",
      signal: controller.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data = await r.json();
        if (!Array.isArray(data.jobs) || !Array.isArray(data.feeds))
          throw Error();
        return data as Catalog;
      })
      .catch(() => {
        cache = undefined;
        throw Error("Job feeds unavailable. Retry or open a portal below.");
      })
      .finally(() => clearTimeout(timer));
  }
  return cache;
}
