import { useState, useMemo } from "react";
import { Compass, ChartNoAxesColumn } from "lucide-react";
import { cohort, discover } from "./outcomes";
import type { Job, State } from "./model";
export function Insights({
  state,
  details,
}: {
  state: State;
  details: (j: Job) => void;
}) {
  const [days, period] = useState(0),
    [search, query] = useState(""),
    [location, where] = useState("");
  const x = useMemo(() => cohort(state, days), [state, days]);
  const terms = [
    ...new Set(
      search
        .toLowerCase()
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ].slice(0, 10);
  const matches = useMemo(() => discover(state.jobs, terms), [search, state]);
  const external = new URLSearchParams({
    keywords: search.trim(),
    location: location.trim(),
  });
  return (
    <>
      <section className="pane analytics">
        <h2>
          <ChartNoAxesColumn /> Application outcomes
        </h2>
        <label className="rolepicker">
          Application date
          <select value={days} onChange={(e) => period(Number(e.target.value))}>
            <option value={0}>All dates</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
        </label>
        <p>
          {x.total} applications · {x.unknown} with unknown dates{" "}
          {days ? "excluded" : "included"}. Saved and archived roles are
          excluded.
        </p>
        {(
          [
            ["Interview stage", x.interview],
            ["Offer stage", x.offer],
            ["Rejection emails on closed roles", x.rejected],
          ] as const
        ).map(([name, count]) => (
          <div className="breakdown" key={name}>
            <span>{name}</span>
            <strong>
              {count} ·{" "}
              {x.total ? Math.round((count * 100) / x.total) + "%" : "N/A"}
            </strong>
          </div>
        ))}
        <p>
          Stages count each role once if it ever reached that stage.{" "}
          {x.closed - x.rejected} closed roles have no recorded rejection email.
        </p>
        <h3>Skills in {x.descriptions} job descriptions</h3>
        {x.common.length ? (
          x.common.map(([skill, n]) => (
            <div className="breakdown" key={skill}>
              <span>{skill}</span>
              <progress aria-label={skill} value={n} max={x.descriptions} />
              <strong>{n}</strong>
            </div>
          ))
        ) : (
          <p>Add job descriptions to see recurring requirements.</p>
        )}
      </section>
      <section className="pane analytics">
        <h2>
          <Compass /> Find similar roles
        </h2>
        <p>
          Search your saved roles by up to ten skills, titles or locations.
          Matches are ranked by the number of terms found.
        </p>
        <label className="rolepicker">
          Search terms
          <input
            type="search"
            value={search}
            placeholder="Java, AWS, Spring Boot"
            maxLength={180}
            onChange={(e) => query(e.target.value)}
          />
        </label>
        {terms.length > 0 && (
          <>
            <p>{matches.length} saved matches</p>
            {matches.slice(0, 8).map(({ j, matched }) => (
              <button
                key={j.id}
                className="discover"
                onClick={() => details(j)}
              >
                <strong>
                  {j.title} · {j.company}
                </strong>
                <small>{matched.join(" · ")}</small>
              </button>
            ))}
            <label className="rolepicker">
              Location for LinkedIn
              <input
                value={location}
                placeholder="Bengaluru, India"
                maxLength={100}
                onChange={(e) => where(e.target.value)}
              />
            </label>
            <a
              className="button control"
              target="_blank"
              rel="noopener noreferrer"
              href={"https://www.linkedin.com/jobs/search/?" + external}
            >
              Search LinkedIn Jobs
            </a>
            <p>
              Opening LinkedIn shares these search terms and location. Resumes
              and tracker records stay private.
            </p>
          </>
        )}
      </section>
    </>
  );
}
