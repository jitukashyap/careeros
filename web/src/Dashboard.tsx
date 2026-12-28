import { Insights } from "./Insights";
import { Coach, Debrief } from "./Coach";
import { useState, useEffect } from "react";
import { type Job, type State, stages } from "./model";
import { evidence, needsAction, review } from "./inbox";
import {
  ChartNoAxesColumn,
  ArrowUpRight,
  Clock,
  BookmarkCheck,
  MessageCircleQuestion,
} from "lucide-react";
export function stats(s: State) {
  const roles = s.jobs.filter((j) => !j.archived && j.stage !== "Saved");
  const unique = new Set(roles.map((j) => j.company.toLowerCase().trim()));
  const wait = roles
    .filter(
      (j) =>
        j.stage === "Applied" &&
        !needsAction(j) &&
        !review(j) &&
        !s.tasks.some((t) => !t.done && t.job === j.id),
    )
    .map((j) => ({
      j,
      at: Date.parse(evidence(j)[0]?.at || j.applied || j.created),
    }))
    .filter((x) => Date.now() - x.at >= 7 * 86400000)
    .sort((a, b) => a.at - b.at);
  return { roles, companies: unique.size, wait };
}
export function Summary({
  state,
  details,
  follow,
}: {
  state: State;
  details: (j: Job) => void;
  follow: (j: Job) => void;
}) {
  const { roles, companies, wait } = stats(state);
  return (
    <div className="dashboard">
      <Insights state={state} details={details} />
      <section className="pane">
        <h2>
          <ChartNoAxesColumn /> Application stages
        </h2>
        <div className="stats">
          <b>{roles.length} applications</b>
          <span>{companies} companies</span>
        </div>
        {stages.slice(1).map((stage, i) => {
          const n = roles.filter((j) => j.stage === stage).length;
          return (
            <div key={stage} className="metric">
              <span>{stage}</span>
              <progress className={"m" + i} value={n} max={roles.length || 1} />
              <b>{n}</b>
            </div>
          );
        })}
        <p>
          Current stages exclude saved and archived roles. Interview invitations
          count even if the interview hasn’t happened yet.
        </p>
      </section>
      <section className="pane">
        <h2>
          <Clock /> Follow-ups to consider
        </h2>
        <p>No update in at least a week and no open reminder.</p>
        {!wait.length && <p>Nothing to follow up on.</p>}
        {wait.slice(0, 7).map(({ j, at }) => (
          <div className="row follow" key={j.id}>
            <button className="grow" onClick={() => details(j)}>
              {j.company}
              <small>
                {j.title} · {Math.floor((Date.now() - at) / 86400000)}d
              </small>
            </button>
            <button className="link" onClick={() => follow(j)}>
              Remind me
            </button>
          </div>
        ))}
      </section>
    </div>
  );
}
function Picker({
  jobs,
  id,
  choose,
  label,
}: {
  jobs: Job[];
  id: string;
  choose: (s: string) => void;
  label: string;
}) {
  return (
    <label className="rolepicker">
      {label}
      <select value={id} onChange={(e) => choose(e.target.value)}>
        {jobs.map((j) => (
          <option value={j.id} key={j.id}>
            {j.company} · {j.title}
            {j.applied ? " · " + j.applied : ""}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Compare({
  jobs,
  details,
}: {
  jobs: Job[];
  details: (j: Job) => void;
}) {
  const [ids, change] = useState([jobs[0]?.id, jobs[1]?.id]);
  if (jobs.length < 2)
    return (
      <div className="empty">
        <BookmarkCheck />
        <h2>Add two roles to compare</h2>
      </div>
    );
  const pair = ids.map((id, i) => jobs.find((j) => j.id === id) ?? jobs[i]);
  const fields: [string, (j: Job) => string][] = [
    ["Role", (j) => j.title],
    ["Stage", (j) => j.stage],
    ["Location", (j) => [j.location, j.mode].filter(Boolean).join(" · ")],
    ["Salary", (j) => j.salary],
    ["Applied", (j) => j.applied],
    ["Latest email", (j) => evidence(j)[0]?.kind],
    ["Requirements", (j) => j.description],
    ["Notes", (j) => j.notes],
  ];
  return (
    <section className="pane compare">
      <div className="pair">
        {pair.map((j, i) => (
          <Picker
            key={i}
            label={"Role " + (i + 1)}
            id={j.id}
            jobs={jobs.filter((x) => x.id !== pair[1 - i].id)}
            choose={(v) => change(i ? [pair[0].id, v] : [v, pair[1].id])}
          />
        ))}
      </div>
      {fields.map(([label, read]) => (
        <div className="compareRow" key={label}>
          <h3>{label}</h3>
          <div className="pair">
            {pair.map((j, i) => (
              <div key={i} className="note">
                {read(j) || "—"}
              </div>
            ))}
          </div>
        </div>
      ))}
      <div className="pair">
        {pair.map((j, i) => (
          <button key={i} className="link" onClick={() => details(j)}>
            Open {j.company}
            <ArrowUpRight />
          </button>
        ))}
      </div>
      <p>
        To fill in missing requirements, edit the job description. Emails may
        omit the salary, location or application date.
      </p>
    </section>
  );
}
export function Practice({
  jobs,
  save,
  busy,
  initial,
}: {
  jobs: Job[];
  save: (j: Job) => void;
  busy: boolean;
  initial: string;
}) {
  const [id, choose] = useState(
    initial || jobs.find((j) => j.stage === "Interview")?.id || jobs[0]?.id,
  );
  const job = jobs.find((j) => j.id === id) ?? jobs[0];
  if (!job)
    return (
      <div className="empty">
        <MessageCircleQuestion />
        <h2>Add an application to start practicing</h2>
      </div>
    );
  return (
    <section className="pane practice">
      <Picker label="Practice for" jobs={jobs} id={job.id} choose={choose} />
      <Answers key={job.id} job={job} save={save} busy={busy} />
    </section>
  );
}
export function questions(job: Job) {
  const requirement = job.description
    .split(/[\n.]/)
    .map((x) => x.trim())
    .find((x) => x.length > 18 && x.length < 180);
  return [
    `Why do you want to join ${job.company} as ${job.title}?`,
    requirement
      ? `What experience shows you can meet this requirement? “${requirement}”`
      : "Which previous project best demonstrates your fit for this role?",
    /developer|engineer|sde|technical|architect/i.test(job.title)
      ? "Walk through a system you built. What broke first as load increased, and how did you diagnose it?"
      : "How would you decide what to prioritize in your first month?",
    "Describe a disagreement with a teammate. What did you do and what changed?",
    "What would you ask the interviewer about the team’s biggest challenge?",
  ];
}
function Answers({
  job,
  save,
  busy,
}: {
  job: Job;
  save: (j: Job) => void;
  busy: boolean;
}) {
  const qs = questions(job);
  const [answers, set] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(job.practice || "{}") || {};
    } catch {
      return {};
    }
  });
  const [i, pick] = useState(0);
  const q = qs[i],
    text = answers[q] || "",
    words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const data = JSON.stringify(answers);
  const remote = job.practice || "{}";
  const [baseline, remember] = useState(remote);
  const conflict = remote !== baseline && remote !== data && baseline !== data;
  function acceptLatest() {
    try {
      set(JSON.parse(remote));
      remember(remote);
    } catch {}
  }
  useEffect(() => {
    if (remote === data) remember(remote);
    else if (data === baseline && remote !== baseline) acceptLatest();
  }, [remote, data, baseline]);

  return (
    <>
      <div className="row questionNav">
        {qs.map((q, k) => (
          <button
            aria-pressed={i === k}
            className={answers[q]?.trim() ? "answered" : ""}
            key={q}
            onClick={() => pick(k)}
          >
            {k + 1}
          </button>
        ))}
        <div className="spacer" />
        {qs.filter((q) => answers[q]?.trim()).length} / 5 drafted
      </div>
      <h2>{q}</h2>
      <p>
        {i === 4
          ? "Ask an open-ended question about the work or the team."
          : "Give a specific example, describe your contribution and explain the outcome."}
      </p>
      <textarea
        aria-label="Your answer"
        placeholder="Write your answer…"
        maxLength={3000}
        rows={8}
        value={text}
        onChange={(e) => set({ ...answers, [q]: e.target.value })}
      />
      <p>
        {words} words · About {Math.ceil((words * 60) / 130)} seconds spoken
      </p>
      <Coach
        key={i}
        job={job}
        index={i}
        text={text}
        answers={answers}
        update={set}
      />
      <Debrief answers={answers} update={set} />
      {data.length > 24000 && (
        <p role="alert">
          Shorten your answers or notes by {data.length - 24000} characters to
          save this role.
        </p>
      )}
      {conflict && (
        <div role="alert">
          <p>
            This role’s answers changed on another device. Copy any unsaved text
            before loading the newer answers.
          </p>
          <button onClick={acceptLatest} className="control">
            Load newer answers
          </button>
        </div>
      )}
      <div className="row actions">
        <button className="control" disabled={!i} onClick={() => pick(i - 1)}>
          Previous
        </button>
        <button
          className="control"
          disabled={i === 4}
          onClick={() => pick(i + 1)}
        >
          Next
        </button>
        <button
          className="primary"
          disabled={
            busy ||
            conflict ||
            data === (job.practice || "{}") ||
            data.length > 24000
          }
          onClick={() => save({ ...job, practice: data })}
        >
          Save answers
        </button>
      </div>
      {data !== (job.practice || "{}") && (
        <p role="status">Save your drafts before leaving this role.</p>
      )}
    </>
  );
}
