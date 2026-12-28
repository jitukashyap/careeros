import { useEffect, useState, useMemo } from "react";
import { ExternalLink, RefreshCw } from "lucide-react";
import { hosted } from "./store";
import { feed } from "./rolesFeed";
import { requirements, pdfText } from "./coverage";
import { rank, type Posting, type Catalog, defaultInterest } from "./jobs";
import type { Job } from "./model";
export const defaultSearch = {
  roles: "",
  city: "",
  skills: defaultInterest,
  source: "",
  years: 3,
};
type Search = typeof defaultSearch;
export function Discover({
  applied,
  compare,
  save,
  busy,
  offline,
  query,
  change,
}: {
  applied: Job[];
  compare: (p: Posting) => void;
  save: (p: Posting) => void;
  busy: boolean;
  offline: boolean;
  query: Search;
  change: (q: Search) => void;
}) {
  const [catalog, load] = useState<Catalog>({ jobs: [], feeds: [] }),
    [loading, wait] = useState(false),
    [message, note] = useState(""),
    [limit, more] = useState(12),
    [reading, read] = useState("");
  async function refresh(force = false) {
    wait(true);
    note("");
    try {
      load(await feed(force));
    } catch (e) {
      note((e as Error).message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if (hosted && !offline) refresh();
  }, [offline]);
  const { roles, city, skills, source, years } = query;
  function set(fields: Partial<Search>) {
    change({ ...query, ...fields });
    more(12);
  }
  const ranked = useMemo(
    () =>
      rank(
        catalog.jobs,
        applied,
        [
          ...new Set(
            skills
              .split(",")
              .map((x) => x.trim())
              .filter(Boolean),
          ),
        ].slice(0, 50),
        roles,
        city,
        source,
        years,
      ),
    [catalog, applied, query],
  );
  const words = encodeURIComponent(roles.split(",")[0] || "Software Engineer"),
    where = encodeURIComponent(city || "India");
  if (offline)
    return (
      <section className="pane">
        <h2>Discovery paused</h2>
        <p>
          Offline mode skips online listings. Open Résumés to compare a pasted
          job description or change mode.
        </p>
      </section>
    );
  return (
    <section className="lab">
      <div className="pane">
        <div className="eyebrow">Role preferences</div>
        <div className="split">
          <label>
            Role or company
            <input
              value={roles}
              onChange={(e) => set({ roles: e.target.value })}
              placeholder="Backend, SDE, AI engineer"
            />
          </label>
          <label>
            Location
            <input
              value={city}
              onChange={(e) => set({ city: e.target.value })}
              placeholder="Bengaluru, or try Remote"
            />
          </label>
          <label>
            Target skills · comma separated
            <textarea
              rows={2}
              value={skills}
              maxLength={800}
              onChange={(e) => set({ skills: e.target.value })}
            />
          </label>
          <div className="split">
            <label>
              Experience
              <select
                value={years}
                onChange={(e) => set({ years: +e.target.value })}
              >
                <option value={-1}>Any</option>
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15].map((y) => (
                  <option key={y} value={y}>
                    {y} years
                  </option>
                ))}
              </select>
            </label>
            <label>
              Source
              <select
                value={source}
                onChange={(e) => set({ source: e.target.value })}
              >
                <option value="">All sources</option>
                {[
                  ...new Set(catalog.feeds.map((x) => x.key.split("/")[0])),
                ].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          </div>
        </div>
        <div className="actions">
          <label className="fileDrop">
            Use skills from a PDF
            <input
              type="file"
              accept=".pdf"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                read("Reading locally…");
                try {
                  const found = requirements(await pdfText(f));
                  if (found.length)
                    set({ skills: found.slice(0, 50).join(", ") });
                  read(
                    found.length
                      ? "Review the detected skills above."
                      : "No known skills detected. Add them above.",
                  );
                } catch {
                  read("Try a text PDF under 3 MB, up to 15 pages.");
                }
              }}
            />
          </label>
          <button className="control" onClick={() => set(defaultSearch)}>
            Reset
          </button>
          {hosted && (
            <button
              className="control"
              disabled={loading}
              onClick={() => refresh(true)}
            >
              <RefreshCw /> Refresh
            </button>
          )}
        </div>
        <div role="status">
          {reading || message || (loading ? "Checking employer boards…" : "")}
        </div>
        <p>
          Ranked locally by matching skills, title and experience. Previously
          saved roles move down. Check remote eligibility and posting status on
          the original listing.
        </p>
        {!!catalog.feeds.length && (
          <details>
            <summary>
              Feed status · employer boards refresh hourly on demand
            </summary>
            {catalog.feeds.map((f) => (
              <p key={f.key}>
                {f.key} · {f.count} · {f.status}{" "}
                {f.checked ? " · " + new Date(f.checked).toLocaleString() : ""}
              </p>
            ))}
          </details>
        )}
      </div>
      <div className="links">
        <b>Search more portals</b>
        {[
          [
            "LinkedIn",
            "https://www.linkedin.com/jobs/search/?keywords=" +
              words +
              "&location=" +
              where,
          ],
          ["Indeed", "https://in.indeed.com/jobs?q=" + words + "&l=" + where],
          [
            "Naukri",
            "https://www.naukri.com/" +
              words.toLowerCase().replaceAll("%20", "-") +
              "-jobs-in-" +
              where.toLowerCase().replaceAll("%20", "-"),
          ],
        ].map(([name, url]) => (
          <a
            className="plainLink"
            key={name}
            target="_blank"
            rel="noreferrer"
            href={url}
          >
            {name} ↗
          </a>
        ))}
      </div>
      <h2>{ranked.length} roles</h2>
      {!ranked.length && !loading && (
        <p>
          {hosted
            ? "Try another role, location or source."
            : "Employer feeds run on the private site. Use the portal links above."}
        </p>
      )}
      <div className="split">
        {ranked
          .slice(0, limit)
          .map(({ p, matched, stretch, possible, tracked }) => (
            <article className="pane opportunity" key={p.url}>
              <div className="eyebrow">
                {p.source}
                {p.source === "ASAI" ? " snapshot" : ""} ·{" "}
                {p.posted ? "Posted " + p.posted : "Posting date unavailable"}
              </div>
              <h3>
                <a href={p.url} target="_blank" rel="noreferrer">
                  {p.title} <ExternalLink />
                </a>
              </h3>
              <b>{p.company}</b>
              <p>
                {[p.location, p.mode, p.experience].filter(Boolean).join(" · ")}
              </p>
              <div className="tags">
                {stretch && <span>Experience stretch</span>}
                {possible && <span>Possible duplicate</span>}
                {matched.length ? (
                  matched.map((x) => <span key={x}>{x}</span>)
                ) : (
                  <small>No selected skills found</small>
                )}
              </div>
              <details>
                <summary>
                  {p.source === "ASAI" ? "Listed skills" : "Job description"}
                </summary>
                <p className="preline">
                  {p.description || "View the original posting for details."}
                </p>
              </details>
              <div className="actions">
                <button className="primary" onClick={() => compare(p)}>
                  Compare résumé
                </button>
                <button
                  className="control"
                  disabled={busy || !!tracked}
                  onClick={() => save(p)}
                >
                  {tracked ? "Tracked" : "Save job"}
                </button>
              </div>
            </article>
          ))}
      </div>
      {limit < ranked.length && (
        <button className="control" onClick={() => more(limit + 12)}>
          Show more roles
        </button>
      )}
    </section>
  );
}
