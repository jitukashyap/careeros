import { hosted } from "./store";
import type { Catalog } from "./jobs";
let cache: Promise<Catalog> | undefined,
  ts = 0;
export function feed(refresh = false) {
  if (refresh || !cache || Date.now() - ts > 3600000) {
    ts = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 34000);
    cache = fetch(hosted ? "/sync/discover" : "/boards.json", {
      cache: "no-store",
      redirect: "error",
      signal: controller.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data = await r.json();
        if (!Array.isArray(data.jobs) || !Array.isArray(data.feeds))
          throw Error();
        if (!hosted) {
          const latest = Math.max(
            ...data.feeds.map(
              (f: Catalog["feeds"][number]) => Date.parse(f.checked || "") || 0,
            ),
          );
          if (!latest || Date.now() - latest > 7 * 86400000) throw Error();
          for (const p of data.jobs) p.stale = true;
        }
        return data as Catalog;
      })
      .catch(() => {
        cache = undefined;
        if (!hosted) return { jobs: [], feeds: [] };
        throw Error("Job feeds unavailable. Retry or open a portal below.");
      })
      .finally(() => clearTimeout(timer));
  }
  return cache;
}
