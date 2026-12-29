import { LocalCoach } from "./LocalCoach";
import { plainDraft, writingNotes } from "./writing";
import { resumeText } from "./resume";
import { Versions } from "./Versions";
import { useState, useRef } from "react";
import { Download, FileText } from "lucide-react";
import { requirements } from "./coverage";
import { fit, comparisonText, suggestion, type Fit } from "./fit";
import { Modes, Review, type Mode } from "./Modes";
import { fileData } from "./store";
import type { State } from "./model";
import type { Posting } from "./jobs";
function save(text: string, file: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([text], { type: "text/plain;charset=utf-8" }),
  );
  link.download = "CareerOS-" + file + ".txt";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 20000);
}
type Variant = { name: string; text: string };
type Analysis = { name: string; result: Fit; text: string };
function highlights(r: Fit) {
  return plainDraft(r.top.join("\n"));
}
export function Match({
  state,
  mode,
  change,
  posting,
  forget,
  shared,
}: {
  state: State;
  mode: Mode;
  change: (m: Mode) => void;
  posting?: Posting & { cv?: Variant };
  forget: () => void;
  shared: boolean;
}) {
  const initial = posting
    ? posting.source === "Compare"
      ? posting.description
      : [posting.title, posting.description].join("\n")
    : "";
  const [description, jd] = useState(initial),
    [terms, setTerms] = useState(requirements(initial).join(", ")),
    [cv, write] = useState(""),
    [files, load] = useState<Variant[]>(posting?.cv ? [posting.cv] : []),
    [working, wait] = useState(false),
    [msg, note] = useState(""),
    [job, pick] = useState(""),
    [reports, show] = useState<Analysis[]>([]),
    [active, select] = useState(0),
    [draft, revise] = useState(""),
    [source, label] = useState(
      posting ? posting.company + " · " + posting.source : "",
    );
  const output = useRef<HTMLDivElement>(null);
  const skills = [
    ...new Set(
      terms
        .split(/,|\n/)
        .map((x) => x.trim())
        .filter(Boolean),
    ),
  ];
  const variants = [
    ...files,
    ...(cv.trim() ? [{ name: "Pasted resume", text: cv }] : []),
  ];
  function reset() {
    show([]);
    select(0);
    note("");
    revise("");
  }
  function choose(text: string) {
    reset();
    jd(text);
    setTerms(requirements(text).join(", "));
  }
  async function read(arr: { name: string; blob: () => Promise<Blob> }[]) {
    reset();
    wait(true);
    const next = [...files],
      failed = [];
    for (const item of arr.slice(0, 5 - files.length)) {
      try {
        next.push({
          name: item.name,
          text: await resumeText(await item.blob(), item.name),
        });
      } catch {
        failed.push(item.name);
      }
    }
    load(next);
    wait(false);
    note(
      [
        failed.length
          ? "Unable to read " + failed.join(", ") + ". Paste the text instead."
          : "",
        arr.length + files.length > 5 ? "Up to five files per review." : "",
      ].join(" "),
    );
  }
  function analyze() {
    const ranking = variants
      .map((v) => ({
        name: v.name,
        text: v.text,
        result: fit(v.text, description, skills),
      }))
      .sort((a, b) => (b.result.score ?? 0) - (a.result.score ?? 0));
    show(ranking);
    select(0);
    revise(highlights(ranking[0].result));
    requestAnimationFrame(() =>
      output.current?.scrollIntoView({ block: "start" }),
    );
  }
  const r = reports[active]?.result;
  return (
    <section className="lab">
      <div className="pane">
        <div className="eyebrow">Resume studio</div>
        <h2>Which version fits this role?</h2>
        <Modes mode={mode} change={change} />
        <div className="split">
          <div className="stack">
            <h3>1 · Job description</h3>
            {mode !== "Offline" && (
              <select
                aria-label="Choose a tracked role"
                value={job}
                onChange={(e) => {
                  pick(e.target.value);
                  label("");
                  choose(
                    state.jobs.find((j) => j.id === e.target.value)
                      ?.description || "",
                  );
                }}
              >
                <option value="">Paste a JD or choose a tracked role</option>
                {state.jobs
                  .filter((j) => !j.archived && j.description)
                  .map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.company} · {j.title}
                    </option>
                  ))}
              </select>
            )}
            {source && (
              <p>
                {source} · Check the original listing and add any missing
                requirements.
              </p>
            )}
            <textarea
              rows={8}
              maxLength={40000}
              aria-label="Job description"
              placeholder="Paste requirements, responsibilities and preferred skills…"
              value={description}
              onChange={(e) => {
                pick("");
                label("");
                choose(e.target.value);
              }}
            />
            <label>
              Skills to check · {skills.length}
              <textarea
                rows={2}
                placeholder="Add any missing skills, separated by commas"
                value={terms}
                maxLength={1600}
                onChange={(e) => {
                  reset();
                  setTerms(e.target.value);
                }}
              />
            </label>
            {description && !skills.length && (
              <p>Add a requirement above to start a custom check.</p>
            )}
          </div>
          <div className="stack">
            <h3>2 · Resume versions</h3>
            {mode !== "Offline" && !!state.docs.length && (
              <select
                disabled={working || files.length >= 5}
                aria-label="Add saved PDF"
                value=""
                onChange={(e) => {
                  const d = state.docs.find((d) => d.id === e.target.value);
                  if (d) read([{ name: d.name, blob: () => fileData(d.id) }]);
                }}
              >
                <option value="">Add a saved PDF</option>
                {state.docs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            )}
            <textarea
              rows={8}
              aria-label="Resume text"
              placeholder="Paste your resume or select up to five files below…"
              value={cv}
              maxLength={60000}
              onChange={(e) => {
                reset();
                write(e.target.value);
              }}
            />
            <label className="fileDrop">
              <FileText /> Add PDF, DOCX or TXT · 3 MB each
              <input
                type="file"
                accept=".pdf,.docx,.txt"
                disabled={working || files.length >= 5}
                multiple
                onChange={(e) => {
                  read(
                    Array.from(e.target.files || []).map((f) => ({
                      name: f.name,
                      blob: async () => f,
                    })),
                  );
                  e.target.value = "";
                }}
              />
            </label>
            {files.map((f, i) => (
              <button
                className="variant"
                disabled={working}
                key={i}
                onClick={() => {
                  reset();
                  load(files.filter((x) => x !== f));
                  if (f === posting?.cv) forget();
                }}
              >
                {f.name} <b>Remove</b>
              </button>
            ))}
            <p>
              These files are read on this device. Use Saved PDFs to keep a copy
              in your workspace.
            </p>
          </div>
        </div>
        <div role="status">
          {working ? "Reading files…" : msg}
          {skills.length > 60 ? "Choose up to 60 requirements." : ""}
        </div>
        {(!description.trim() || !skills.length || !variants.length) && (
          <p>
            To compare, add{" "}
            {[
              !description.trim() ? "a job description" : "",
              !skills.length ? "at least one skill" : "",
              !variants.length ? "a resume" : "",
            ]
              .filter(Boolean)
              .join(" and ")}
            .
          </p>
        )}
        <div className="actions">
          <button
            className="primary"
            disabled={
              working ||
              !description.trim() ||
              !skills.length ||
              skills.length > 60 ||
              !variants.length
            }
            onClick={analyze}
          >
            Compare{" "}
            {variants.length > 1 ? variants.length + " versions" : "resume"}
          </button>
          <button
            className="control"
            disabled={working}
            onClick={() => {
              choose("");
              write("");
              load([]);
              forget();
              pick("");
              label("");
            }}
          >
            Clear
          </button>
        </div>
      </div>
      {r && (
        <div className="pane" ref={output} aria-live="polite">
          <div className="eyebrow">
            {reports.length > 1 ? "Version comparison" : "Suggested focus"}
          </div>
          <h2>{r.focus} resume</h2>
          <button
            className="control jumpPlan"
            onClick={() => document.getElementById("resumePlan")?.focus()}
          >
            View plan and AI options
          </button>
          {reports.length > 1 && <Versions reports={reports} />}
          {reports.map((v, i) => (
            <button
              className="variant"
              aria-pressed={active === i}
              key={i}
              onClick={() => {
                select(i);
                revise(highlights(v.result));
              }}
            >
              <span>
                {i + 1}. {v.name}
              </span>
              <b>{v.result.score}%</b>
            </button>
          ))}
          <p>
            Weighted evidence score · required ×3, core ×2, preferred ×1. Action
            examples get full credit, mentions get 40%. Check the lines for
            context. This cannot predict an ATS decision.
          </p>
          {r.exp && (
            <p>
              <b>Check experience manually</b> · {r.exp}
            </p>
          )}
          <div className="metrics">
            {[
              ["Missing", r.gaps.length],
              ["Mentioned", r.weak.length],
              ["With examples", r.proven.length],
            ].map(([title, n]) => (
              <div key={title}>
                <strong>{n}</strong>
                {title}
              </div>
            ))}
          </div>
          <h3>What to improve first</h3>
          {r.rows
            .filter((x) => x.quality < 1)
            .slice(0, 3)
            .map((x) => (
              <div key={x.term} className="fix">
                <b>
                  {x.term} · {x.level}
                </b>
                <p>{suggestion(x.term, x.quality)}</p>
              </div>
            ))}
          {r.proven.length === r.rows.length && (
            <p>
              Examples found for every selected skill. Verify your dates, scope
              and results against the original JD.
            </p>
          )}
          <div id="resumePlan" className="planAnchor" tabIndex={-1}>
            <Modes mode={mode} change={change} />
            <Review key={mode + active} shared={shared} mode={mode} r={r} />
          </div>
          <h3>Evidence by requirement</h3>
          {r.rows.map((x) => (
            <details key={x.term} className="proof">
              <summary>
                {x.term} · {x.level}{" "}
                <span>
                  {x.quality === 1
                    ? "Example"
                    : x.quality
                      ? "Mention"
                      : "Missing"}
                </span>
              </summary>
              <p>
                <b>Job</b> · {x.need}
              </p>
              <p>
                <b>Resume</b> · {x.line || "No matching line"}
              </p>
              {suggestion(x.term, x.quality)}
            </details>
          ))}
          <details className="draftTools" open>
            <summary>Edit resume wording</summary>
            <p>
              Start with the matching lines or bring in the full text. Check the
              wording against your source before using it. Your original file
              stays unchanged.
            </p>
            <div className="actions">
              <button
                className="control"
                onClick={() => revise(reports[active].text)}
              >
                Load original text
              </button>
              <button
                className="control"
                disabled={!r.top.length}
                onClick={() => revise(highlights(r))}
              >
                Use matching lines
              </button>
              <button
                className="control"
                disabled={plainDraft(draft) === draft}
                onClick={() => revise(plainDraft(draft))}
              >
                Simplify wording
              </button>
            </div>
            {writingNotes(draft).map((note) => (
              <p key={note}>{note}</p>
            ))}
            <label>
              Editable draft
              <textarea
                rows={6}
                value={draft}
                onChange={(e) => revise(e.target.value)}
              />
            </label>
            {draft.trim() && <LocalCoach task="resume" input={draft} />}
          </details>
          <div className="actions">
            {draft && (
              <button className="control" onClick={() => save(draft, "draft")}>
                Download draft
              </button>
            )}
            <button
              className="control"
              onClick={() => save(comparisonText(r), "analysis")}
            >
              <Download />
              Save report
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
