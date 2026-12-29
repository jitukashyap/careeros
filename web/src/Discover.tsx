import { resumeText } from "./resume";
import { Clipper } from "./Clipper";
import type { parseClip } from "./clip";
import { defaultSearch, type Search } from "./preferences";
import { useDeferredValue, useEffect, useState, useMemo } from "react";
import { ExternalLink, RefreshCw } from "lucide-react";
import { fit } from "./fit";
import { hosted } from "./store";
import { feed } from "./rolesFeed";
import { requirements } from "./coverage";
import { rank, indiaRegion, type Posting, type Catalog } from "./jobs";
import type { Job } from "./model";
export function Discover({
  applied,
  review,
  compare,
  save,
  busy,
  offline,
  query,
  change,
}: {
  applied: Job[];
  review: (clip: ReturnType<typeof parseClip>) => void;
  compare: (p: Posting, cv?: { name: string; text: string }) => void;
  save: (p: Posting) => void;
  busy: boolean;
  offline: boolean;
  query: Search;
  change: (q: Search) => void;
}) {
  const [cv, remember] = useState<{ name: string; text: string }>();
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
    if (!offline) refresh();
  }, [offline]);
  const { roles, city, skills, source, years } = query;
  function set(fields: Partial<Search>) {
    change({ ...query, ...fields });
    more(12);
  }
  const deferred = useDeferredValue(query);
  const ranked = useMemo(() => {
    const { roles, city, skills, source, years } = deferred;
    return rank(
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
      cv?.text,
    ).filter(
      (x) =>
        (!deferred.indiaRegionOnly || indiaRegion(x.p.location)) &&
        (!deferred.hideStretch || !x.stretch) &&
        (!deferred.hideTracked || !x.tracked),
    );
  }, [catalog, applied, deferred, cv]);
  const visible = useMemo(
    () =>
      ranked.slice(0, limit).map((row) => ({
        ...row,
        report: cv
          ? fit(cv.text, row.p.title + "\n" + row.p.description)
          : undefined,
      })),
    [ranked, limit, cv],
  );
  const words = encodeURIComponent(roles.split(",")[0] || "Software Engineer"),
    where = encodeURIComponent(city || "India");
  if (offline)
    return (
      <section className="pane">
        <h2>Discovery paused</h2>
        <p>
          Offline mode skips online listings. Open Resumes to compare a pasted
          job description or change mode.
        </p>
      </section>
    );
  return (
    <section className="lab discovery">
      <div className="pane">
        <Clipper review={review} applied={applied} />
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
            Rank with a resume (PDF, DOCX or TXT)
            <input
              type="file"
              accept=".pdf,.docx,.txt"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                read("Reading locally…");
                try {
                  const text = await resumeText(f, f.name);
                  remember({ name: f.name, text });
                  const found = requirements(text);
                  if (found.length)
                    set({ skills: found.slice(0, 50).join(", ") });
                  read(
                    found.length
                      ? "Review the detected skills above."
                      : "No known skills detected. Add them above.",
                  );
                } catch {
                  read(
                    "Use PDF, DOCX or TXT under 3 MB. PDFs need selectable text and up to 15 pages.",
                  );
                }
              }}
            />
          </label>
          <button
            className="control"
            onClick={() => {
              remember(undefined);
              read("");
              set(defaultSearch);
            }}
          >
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
          {reading} {message} {loading ? "Checking employer boards…" : ""}
          {cv && (
            <p>
              <b>{cv.name}</b> · Resume evidence now influences ranking. Compare
              carries this version forward. Reset clears it.
            </p>
          )}
        </div>
        <p>
          Ranked locally by matching skills, title and experience. Previously
          saved roles move down. Check remote eligibility and posting status on
          the original listing.
        </p>
        <div className="actions">
          <button
            className="control"
            aria-pressed={query.hideStretch}
            onClick={() => set({ hideStretch: !query.hideStretch })}
          >
            {query.hideStretch ? "✓ " : ""}Hide experience stretches
          </button>
          <button
            className="control"
            aria-pressed={query.hideTracked}
            onClick={() => set({ hideTracked: !query.hideTracked })}
          >
            {query.hideTracked ? "✓ " : ""}Hide tracked jobs
          </button>
          <button
            className="control"
            aria-pressed={query.indiaRegionOnly}
            onClick={() => set({ indiaRegionOnly: !query.indiaRegionOnly })}
          >
            {query.indiaRegionOnly ? "✓ " : ""}India, APAC or worldwide
          </button>
        </div>
        {!!catalog.feeds.length && (
          <details>
            <summary>
              {hosted
                ? "Feed status · hourly cache"
                : "Feed snapshot · verify availability"}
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
          ["Wellfound", "https://wellfound.com/jobs"],
          ["Instahyre", "https://www.instahyre.com/search-jobs/"],
          ["YC Jobs", "https://www.ycombinator.com/jobs"],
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
            {name} <ExternalLink aria-hidden="true" />
          </a>
        ))}
      </div>
      <h2 aria-live="polite" aria-busy={query !== deferred || loading}>
        {loading ? "Checking roles…" : ranked.length + " roles"}
      </h2>
      {!ranked.length && !loading && (
        <p>
          {hosted
            ? "Try another role, location or source."
            : "Check your filters, import a job file or use a portal above."}
        </p>
      )}
      <div className="split">
        {visible.map(({ p, matched, stretch, possible, tracked, report }) => (
          <article className="pane opportunity" key={p.url}>
            <div className="eyebrow">
              {p.source === "Jobicy" ? (
                <a href="https://jobicy.com" target="_blank" rel="noreferrer">
                  Jobs by Jobicy
                </a>
              ) : (
                p.source
              )}
              {p.stale
                ? " · stale feed"
                : p.source === "ASAI"
                  ? " snapshot"
                  : ""}{" "}
              · {p.posted ? "Posted " + p.posted : "Posting date unavailable"}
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
            {report && report.score !== null && (
              <div className="quickFit">
                <strong>
                  {report.score}% evidence · {report.focus}
                </strong>
                <p>
                  {report.proven.length} with examples · {report.weak.length}{" "}
                  mentions · {report.gaps.length} missing
                </p>
                {report.gaps.length > 0 && (
                  <p>
                    Check first ·{" "}
                    {report.gaps
                      .slice(0, 3)
                      .map((x) => x.term)
                      .join(", ")}
                  </p>
                )}
              </div>
            )}
            <details>
              <summary>
                {p.source === "ASAI" ? "Listed skills" : "Job description"}
              </summary>
              <p className="preline">
                {p.description || "View the original posting for details."}
              </p>
            </details>
            <div className="actions">
              <button className="primary" onClick={() => compare(p, cv)}>
                Compare resume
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
