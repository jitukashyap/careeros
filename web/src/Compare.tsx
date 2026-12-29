import { resumeText } from "./resume";
import { useState, useRef, useEffect } from "react";
import {
  Plus,
  X,
  Scale,
  FileText,
  BriefcaseBusiness,
  Search,
  Check,
  Upload,
} from "lucide-react";
import { Modes, Review, type Mode } from "./Modes";
import { Match } from "./Match";

import { fileData } from "./store";
import { evidence } from "./inbox";
import { assess, evidenceLabel, letters } from "./comparison";
import type { State, Job } from "./model";
import type { Posting } from "./jobs";
type Slot = { id: string; title: string; description: string };
type Variant = { text: string; name: string };
type Props = {
  state: State;
  mode: Mode;
  change: (m: Mode) => void;
  shared: boolean;
  details: (j: Job) => void;
  first: string;
};
const countLabel = (n: number, word: string) =>
  n + " " + word + (n === 1 ? "" : "s");
const fresh = (): Slot => ({ id: "", title: "", description: "" });
const examples = [
  {
    id: "",
    title: "Backend engineer",
    description: "Required: Java, Spring Boot and AWS. Preferred: Kafka.",
  },
  {
    id: "",
    title: "AI engineer",
    description: "Required: Python, RAG and LLM evaluation. Preferred: AWS.",
  },
];
const exampleCV =
  "Built Java services in Spring Boot and deployed them on AWS.\nSkills: Kafka, Python";
export function Compare(props: Props) {
  const { state, first, mode, change, shared, details } = props;
  const jobs = state.jobs.filter((j) => !j.archived);
  const [view, tab] = useState(0),
    [revision, revise] = useState(0),
    [slots, set] = useState<Slot[]>([{ ...fresh(), id: first }, fresh()]),
    [query, search] = useState(""),
    [cv, write] = useState<Variant>({ text: "", name: "" }),
    [loading, wait] = useState(false),
    [error, tell] = useState(""),
    [example, demo] = useState(false),
    [result, show] = useState<ReturnType<typeof assess>>(),
    [filter, choose] = useState("All skills"),
    [diff, toggle] = useState(false),
    [target, select] = useState<Posting & { cv?: Variant }>();
  const output = useRef<HTMLDivElement>(null),
    top = useRef<HTMLDivElement>(null);
  const pair = slots.map((s, i) => {
    const job = jobs.find((j) => j.id === s.id);
    return {
      job,
      title: job
        ? job.company + " · " + job.title
        : s.title.trim() || "Role " + letters[i],
      description: job?.description ?? s.description,
    };
  });
  const sources = pair
    .filter((x) => x.job)
    .map((x) => x.job?.id + "." + x.job?.version)
    .join("|");
  useEffect(() => {
    show(undefined);
  }, [sources]);
  const ready = pair.filter((p) => p.job || p.description.trim()).length;
  const available = jobs.filter(
    (j) =>
      !slots.some((s) => s.id === j.id) &&
      [j.company, j.title, j.location, j.stage]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
  );
  function reset() {
    show(undefined);
    choose("All skills");
    toggle(false);
    tell("");
    demo(false);
  }
  function patch(i: number, s: Slot) {
    reset();
    set(slots.map((x, k) => (k === i ? s : x)));
  }
  function update(v: Variant) {
    reset();
    write(v);
  }
  function run(items = pair.map((x) => x.description), text = cv.text) {
    show(assess(items, text));
    choose("All skills");
    toggle(false);
    requestAnimationFrame(() => {
      output.current?.focus({ preventScroll: true });
      output.current?.scrollIntoView({ block: "start" });
    });
  }
  function tryExample() {
    reset();
    set(examples);
    demo(true);
    write({ name: "Example resume", text: exampleCV });
    run(
      examples.map((s) => s.description),
      exampleCV,
    );
  }
  function clear() {
    reset();
    set([fresh(), fresh()]);
    write({ name: "", text: "" });
    search("");
    select(undefined);
    revise((x) => x + 1);
  }
  async function read(name: string, get: () => Promise<Blob>) {
    wait(true);
    reset();
    try {
      update({ name, text: await resumeText(await get(), name) });
    } catch {
      tell(
        "Use PDF, DOCX or TXT up to 3 MB or paste the text. PDFs need selectable text and up to 15 pages. The previous input is unchanged.",
      );
    } finally {
      wait(false);
    }
  }
  function openStudio(i: number) {
    const p = pair[i];
    revise((x) => x + 1);
    select({
      company: p.job?.company || p.title,
      title: p.job?.title || p.title,
      description: p.description,
      source: "Compare",
      posted: "",
      url: p.job?.url || "",
      location: p.job?.location || "",
      mode: p.job?.mode || "",
      experience: "",
      cv: cv.text.trim()
        ? { ...cv, name: cv.name || "Pasted resume" }
        : undefined,
    });
    tab(1);
    requestAnimationFrame(() => top.current?.scrollIntoView());
  }
  const focusIndex =
    result?.winners.length === 1
      ? letters.indexOf(result.winners[0])
      : undefined;
  const withCV = !!cv.text.trim();
  const fields: [string, (j: Job) => string][] = [
    ["Stage", (j) => j.stage],
    ["Location", (j) => j.location],
    ["Work mode", (j) => j.mode],
    ["Salary", (j) => j.salary],
    ["Offer", (j) => j.offer || ""],
    ["Decide by", (j) => j.deadline || ""],
    ["Referral", (j) => j.referral || ""],
    ["Applied", (j) => j.applied],
    ["Latest email", (j) => evidence(j)[0]?.kind || ""],
    [
      "Next reminder",
      (j) => {
        const t = state.tasks
          .filter((t) => !t.done && t.job === j.id)
          .sort((a, b) => a.due.localeCompare(b.due))[0];
        return t ? t.title + " · " + t.due.replace("T", " ") : "None scheduled";
      },
    ],
    ["Notes", (j) => j.notes],
  ];
  const facts = fields
    .map(([label, read]) => ({
      label,
      values: pair.map((p) =>
        p.job ? read(p.job) || "Not recorded" : "Not recorded",
      ),
    }))
    .filter((f) => !diff || new Set(f.values).size > 1);
  const visible = result?.skills.filter(
    (x) =>
      filter === "All skills" ||
      (filter === "Shared"
        ? x.common
        : filter === "Differences"
          ? x.different
          : x.cells.some((c) => c && c.quality < 1)),
  );
  const heads = (
    <tr>
      <th scope="col">Role</th>
      {pair.map((p, i) => (
        <th scope="col" key={i}>
          <span className="letter">{letters[i]}</span>
          {p.title}
        </th>
      ))}
    </tr>
  );
  return (
    <section className="lab weighing" ref={top}>
      <div className="scopeTabs">
        <button aria-pressed={view === 0} onClick={() => tab(0)}>
          <BriefcaseBusiness />
          Jobs <small>2–5 roles · one optional resume</small>
        </button>
        <button aria-pressed={view === 1} onClick={() => tab(1)}>
          <FileText />
          Resume versions <small>One job · up to five files plus text</small>
        </button>
      </div>
      <div hidden={view !== 0}>
        <div className="pane">
          <div className="bar">
            <h2>Which jobs should I prioritize?</h2>
            <div className="actions">
              {!withCV && !ready && !slots.some((s) => s.title) && (
                <button
                  className="link"
                  onClick={tryExample}
                  disabled={loading}
                >
                  Try an example
                </button>
              )}
              <button className="control" disabled={loading} onClick={clear}>
                Reset
              </button>
            </div>
          </div>
          <p>
            Choose a saved job or paste a description in each slot. Pasted jobs
            stay in this comparison.
          </p>
          {jobs.length > 6 && (
            <label className="jobQuery">
              <Search />
              <input
                type="search"
                value={query}
                onChange={(e) => search(e.target.value)}
                placeholder="Filter saved jobs by company, title, location or stage"
                aria-label="Filter saved jobs"
              />
            </label>
          )}
          <div className="slotGrid">
            {pair.map(({ job }, i) => (
              <div className="slot" key={i}>
                <div className="bar">
                  <b>
                    <span className="letter">{letters[i]}</span>Role{" "}
                    {letters[i]}
                  </b>
                  {slots.length > 2 && (
                    <button
                      aria-label={"Remove role " + letters[i]}
                      onClick={() => {
                        reset();
                        set(slots.filter((_, k) => k !== i));
                      }}
                    >
                      <X />
                    </button>
                  )}
                </div>
                {jobs.length > 0 && (
                  <select
                    value={job?.id || ""}
                    aria-label={"Saved job " + letters[i]}
                    onChange={(e) =>
                      patch(i, { ...slots[i], id: e.target.value })
                    }
                  >
                    <option value="">
                      {available.length
                        ? "Choose a saved job or paste below"
                        : "Paste a description below"}
                    </option>
                    {[...(job ? [job] : []), ...available].map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.company} · {j.title} · {j.stage}
                        {j.applied ? " · " + j.applied : ""}
                      </option>
                    ))}
                  </select>
                )}
                {job ? (
                  <>
                    <p>
                      {job.description.trim() ? (
                        <>
                          <Check />
                          Description available
                        </>
                      ) : (
                        "No job description. You can compare job details or paste the requirements."
                      )}
                    </p>
                    <div className="actions">
                      <button className="link" onClick={() => details(job)}>
                        Open job
                      </button>
                      <button
                        className="link"
                        onClick={() =>
                          patch(i, {
                            id: "",
                            title: job.company + " · " + job.title,
                            description: job.description,
                          })
                        }
                      >
                        Edit as a copy
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <input
                      aria-label={"Role " + letters[i] + " title"}
                      placeholder="Job title or company (optional)"
                      maxLength={160}
                      value={slots[i].title}
                      onChange={(e) =>
                        patch(i, { ...slots[i], title: e.target.value })
                      }
                    />
                    <textarea
                      aria-label={"Role " + letters[i] + " description"}
                      rows={4}
                      maxLength={40000}
                      placeholder="Paste job description and requirements…"
                      value={slots[i].description}
                      onChange={(e) =>
                        patch(i, { ...slots[i], description: e.target.value })
                      }
                    />
                  </>
                )}
              </div>
            ))}
          </div>
          <div className="actions">
            {slots.length < 5 && (
              <button
                className="control"
                onClick={() => {
                  reset();
                  set([...slots, fresh()]);
                }}
              >
                <Plus />
                Add role
              </button>
            )}
            <span>
              {ready} of {slots.length} ready
            </span>
          </div>
          <div className="cvLine">
            <h3>
              Check my resume against every job <small>Optional</small>
            </h3>
            <div className="split">
              <textarea
                aria-label="Resume for all jobs"
                disabled={loading}
                rows={3}
                maxLength={60000}
                placeholder="Paste resume text to see evidence scores and gaps…"
                value={cv.text}
                onChange={(e) => update({ name: "", text: e.target.value })}
              />
              <div className="stack">
                <label className="fileDrop">
                  <Upload />
                  Use PDF, DOCX or TXT · 3 MB max
                  <input
                    type="file"
                    accept=".pdf,.docx,.txt"
                    disabled={loading}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) read(f.name, async () => f);
                      e.target.value = "";
                    }}
                  />
                </label>
                {mode !== "Offline" && state.docs.length > 0 && (
                  <select
                    aria-label="Use saved resume"
                    value=""
                    disabled={loading}
                    onChange={(e) => {
                      const d = state.docs.find((d) => d.id === e.target.value);
                      if (d) read(d.name, () => fileData(d.id));
                    }}
                  >
                    <option value="">Use a saved PDF</option>
                    {state.docs.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                )}
                {withCV && (
                  <button
                    className="link"
                    disabled={loading}
                    onClick={() => update({ name: "", text: "" })}
                  >
                    Remove {cv.name || "resume"}
                  </button>
                )}
              </div>
            </div>
            <div role="status">{loading ? "Reading file…" : error}</div>
          </div>
          <div className="actions">
            <button
              className="primary"
              disabled={loading || ready !== slots.length}
              onClick={() => run()}
            >
              <Scale />
              Compare {slots.length} jobs
            </button>
            {ready !== slots.length ? (
              <span>
                Fill {slots.length - ready} more{" "}
                {slots.length - ready === 1 ? "slot" : "slots"} to compare.
              </span>
            ) : (
              <span>Scoring runs on this device.</span>
            )}
          </div>
        </div>
        {result && (
          <div className="pane results" ref={output} tabIndex={-1}>
            <div className="eyebrow">
              {example ? "Fictional example · " : ""}Comparison results
            </div>
            <h2>
              {!withCV
                ? "What do these jobs have in common?"
                : !result.winners.length
                  ? "Some roles need more information"
                  : result.winners.length > 1
                    ? "Equal top coverage · " + result.winners.join(", ")
                    : "Strongest resume coverage · " +
                      pair[letters.indexOf(result.winners[0])].title}
            </h2>
            <p>
              {countLabel(
                result.skills.filter((x) => x.common).length,
                "shared skill",
              )}{" "}
              ·{" "}
              {countLabel(
                result.skills.filter((x) => x.different).length,
                "difference",
              )}{" "}
              in skills or priority.{" "}
              {withCV
                ? "Scores measure evidence in the supplied text. Verify the full job descriptions, experience and eligibility before deciding."
                : "Add a resume above and compare again to see which roles your examples support."}
            </p>
            {withCV && result.skills.length > 0 && (
              <button
                className="control jumpPlan"
                onClick={() => {
                  document.getElementById("jobsPlan")?.focus();
                  document.getElementById("jobsPlan")?.scrollIntoView();
                }}
              >
                View plan and AI options
              </button>
            )}
            <div className="slotGrid">
              {pair.map((p, i) => {
                const r = result.reports[i],
                  gap = r.rows.find((x) => x.quality < 1);
                return (
                  <article className="outcome" key={i}>
                    <span className="letter">{letters[i]}</span>
                    <strong>{p.title}</strong>
                    {r.score === null ? (
                      <p>
                        Unscored ·{" "}
                        {p.description.trim()
                          ? "No recognized skills. Use Review resume to add custom skills."
                          : "Add a job description for skill analysis."}
                      </p>
                    ) : withCV ? (
                      <>
                        <div className="score">
                          <strong>{r.score}%</strong> evidence coverage
                        </div>
                        <progress
                          max={100}
                          value={r.score}
                          aria-label={
                            "Role " + letters[i] + " evidence coverage"
                          }
                        />
                        <p>
                          {countLabel(r.proven.length, "example")} ·{" "}
                          {countLabel(r.weak.length, "mention")}·{" "}
                          {r.gaps.length} missing
                        </p>
                        <p>
                          {gap
                            ? (gap.quality
                                ? "Show an example for "
                                : "Check for evidence of ") +
                              gap.term +
                              " (" +
                              gap.level.toLowerCase() +
                              ")."
                            : "Check the examples against the original listing."}
                        </p>
                      </>
                    ) : (
                      <p>
                        {countLabel(r.rows.length, "recognized skill")} ·{" "}
                        {r.rows
                          .slice(0, 4)
                          .map((x) => x.term)
                          .join(", ")}
                      </p>
                    )}
                    {result.reports.every((item) => item.rows.length > 0) &&
                      result.skills.some(
                        (x) =>
                          x.cells[i] && x.cells.filter(Boolean).length === 1,
                      ) && (
                        <p>
                          <strong>Only in {letters[i]} </strong>
                          {result.skills
                            .filter(
                              (x) =>
                                x.cells[i] &&
                                x.cells.filter(Boolean).length === 1,
                            )
                            .map((x) => x.term)
                            .slice(0, 5)
                            .join(", ")}
                        </p>
                      )}
                    {r.exp && <p>Experience · {r.exp}</p>}
                    <button className="control" onClick={() => openStudio(i)}>
                      Review resume for {letters[i]}
                    </button>
                    <details>
                      <summary>Original description</summary>
                      <p className="preline">
                        {p.description || "No description supplied."}
                      </p>
                    </details>
                  </article>
                );
              })}
            </div>
            {withCV && (
              <p>
                Required skills count ×3, core ×2 and preferred ×1. Examples
                earn full credit, mentions earn 40% and missing evidence earns
                none. Wording checks can miss context. Each role uses up to 60
                recognized skills.
              </p>
            )}
            {!!result.skills.length && (
              <>
                <h3>Skills side by side</h3>
                <div className="actions">
                  {[
                    "All skills",
                    "Differences",
                    "Shared",
                    ...(withCV ? ["Evidence gaps"] : []),
                  ].map((f) => (
                    <button
                      className="control"
                      key={f}
                      aria-pressed={filter === f}
                      onClick={() => choose(f)}
                    >
                      {f}
                    </button>
                  ))}
                </div>
                <p>
                  Expand a requirement to check the source. “Not found” means
                  the skill wasn’t detected in that description.
                </p>
                {visible?.length ? (
                  <div
                    className="scrollGrid"
                    role="region"
                    tabIndex={0}
                    aria-label="Skill evidence"
                  >
                    <table>
                      <thead>{heads}</thead>
                      <tbody>
                        {visible.map((x) => (
                          <tr key={x.term}>
                            <th scope="row">{x.term}</th>
                            {x.cells.map((c, i) => (
                              <td key={i}>
                                {c ? (
                                  <details>
                                    <summary>
                                      {c.level}
                                      {withCV && (
                                        <small
                                          className={
                                            c.quality === 1
                                              ? "good"
                                              : c.quality
                                                ? "partial"
                                                : "missing"
                                          }
                                        >
                                          {evidenceLabel(c.quality)}
                                        </small>
                                      )}
                                    </summary>
                                    <b>Job</b>
                                    <p>{c.need}</p>
                                    {withCV && (
                                      <>
                                        <b>Resume</b>
                                        <p>
                                          {c.line || "No matching line found."}
                                        </p>
                                      </>
                                    )}
                                  </details>
                                ) : pair[i].description.trim() ? (
                                  "Not found"
                                ) : (
                                  "No description"
                                )}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p>No skills in this view. Select All skills to reset.</p>
                )}
              </>
            )}
            {pair.some((p) => p.job) && (
              <>
                <div className="bar">
                  <h3>Job details</h3>
                  <button
                    className="control"
                    aria-pressed={diff}
                    onClick={() => toggle(!diff)}
                  >
                    Differences only
                  </button>
                </div>
                {facts.length ? (
                  <div
                    className="scrollGrid"
                    role="region"
                    tabIndex={0}
                    aria-label="Job details"
                  >
                    <table>
                      <thead>{heads}</thead>
                      <tbody>
                        {facts.map((f) => (
                          <tr key={f.label}>
                            <th scope="row">{f.label}</th>
                            {f.values.map((v, i) => (
                              <td key={i}>{v}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p>No differences in recorded details.</p>
                )}
              </>
            )}
            {withCV && result.skills.length > 0 && (
              <div id="jobsPlan" className="planAnchor" tabIndex={-1}>
                <Modes mode={mode} change={change} />
                <Review
                  key={mode}
                  mode={mode}
                  shared={shared}
                  reports={result.reports}
                  focusIndex={focusIndex}
                  overview={result.overview}
                  terms={result.skills.map((x) => x.term)}
                />
              </div>
            )}
          </div>
        )}
      </div>
      <div hidden={view !== 1}>
        <Match
          key={revision}
          state={state}
          mode={mode}
          change={change}
          posting={target}
          forget={() => select(undefined)}
          shared={shared}
        />
      </div>
    </section>
  );
}
