import { useState } from "react";
import { ExternalLink, Inbox, Mail, UploadCloud } from "lucide-react";
import { type Job, type State, stages } from "./model";
import * as db from "./store";
import {
  plan,
  readFiles,
  group,
  thread,
  evidence,
  latest,
  type Message,
  type Choice,
  type Candidate,
} from "./inbox";

export function Timeline({ job }: { job: Job }) {
  const events = evidence(job);
  if (!events.length) return null;
  return (
    <section className="mailHistory">
      <h3>
        <Mail /> Email history
      </h3>
      {events.map((e) => (
        <div key={e.id} className="row">
          <time>
            {new Date(e.at).toLocaleDateString(undefined, {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </time>
          <b className="grow">{e.kind}</b>
          {thread(e) ? (
            <a
              className="link"
              href={thread(e)}
              target="_blank"
              rel="noreferrer"
            >
              {e.source}
              <ExternalLink />
            </a>
          ) : (
            e.source
          )}
        </div>
      ))}
      {!job.applied && (
        <p>The email date is shown until you add the application date.</p>
      )}
    </section>
  );
}
export function ImportPanel({
  s,
  save,
  busy,
}: {
  s: State;
  save: (jobs: Job[]) => void;
  busy: boolean;
}) {
  const [items, set] = useState<Choice[]>([]),
    [status, say] = useState(""),
    [loading, load] = useState(false);
  const [messages, cache] = useState<Message[]>([]),
    [next, page] = useState("");
  const chosen = items.filter((x) => x.selected);
  const locked = loading || busy;
  function prepare(rows: Candidate[], manual: boolean) {
    const choices = plan(rows, s.jobs);
    set(manual ? choices.map((x) => ({ ...x, selected: false })) : choices);
    say(
      !rows.length
        ? "No matching applications found."
        : !choices.length
          ? "These emails are already tracked."
          : choices.length +
            " to review · " +
            (rows.length - choices.length) +
            " already tracked",
    );
  }
  async function fetchMail() {
    load(true);
    say("Checking Gmail…");
    try {
      const data = await db.scanGmail(next);
      const all = [...messages, ...data.messages];
      cache(all);
      page(data.next);
      prepare(group(all), true);
    } catch {
      say(
        "Gmail could not finish the scan. Sign in again or import downloaded emails.",
      );
    } finally {
      load(false);
    }
  }
  async function files(list: File[]) {
    if (!list.length) return;
    set([]);
    cache([]);
    page("");
    load(true);
    say("Reading files on this device…");
    try {
      prepare(
        await readFiles(list),
        list.some((f) => /\.eml$/i.test(f.name)),
      );
    } catch {
      say(
        "Could not read the file. Choose a CareerOS inbox file or .eml emails, up to 30 MB total.",
      );
    } finally {
      load(false);
    }
  }
  function change(i: number, patch: Partial<Choice>) {
    set(items.map((x, k) => (i === k ? { ...x, ...patch } : x)));
  }
  const duplicate = new Set(chosen.map((x) => x.job.id)).size !== chosen.length;
  return (
    <div className="inboxPanel">
      <p>
        {s.gmailEnabled && !s.gmailConnected
          ? "Connect Gmail in Settings to scan your inbox or choose a file below."
          : s.gmailEnabled
            ? "Scan the last 90 days for confirmations and updates, 25 messages at a time. Each scan refreshes your review list."
            : "Choose your private CareerOS tracker file or downloaded Gmail messages. File imports are separate from automatic Gmail updates."}
      </p>
      <div className="row pick">
        {s.gmailEnabled && s.gmailConnected && (!messages.length || next) && (
          <button className="primary" disabled={locked} onClick={fetchMail}>
            <Inbox />
            {next ? "Load more emails" : "Scan Gmail"}
          </button>
        )}
        <label className="control">
          <UploadCloud />
          Choose files
          <input
            className="sr"
            type="file"
            multiple
            accept=".html,.json,.eml"
            disabled={locked}
            onChange={(e) => {
              files(Array.from(e.target.files || []));
              e.target.value = "";
            }}
          />
        </label>
      </div>
      <p className="fine">
        HTML, JSON or EML · Up to 30 MB.{" "}
        {db.demo && !db.hosted
          ? "Saved only in this browser."
          : "Only approved entries are saved to your account."}{" "}
        Email bodies and attachments are excluded.
      </p>
      <p role="status">{status}</p>
      {!!items.length && (
        <>
          <div className="row bulk">
            <b>{chosen.length} selected</b>
            <div className="spacer" />
            <button
              className="link"
              disabled={locked}
              onClick={() =>
                set(items.map((x) => ({ ...x, selected: !x.job.version })))
              }
            >
              Select new
            </button>
            <button
              className="link"
              disabled={locked}
              onClick={() => set(items.map((x) => ({ ...x, selected: false })))}
            >
              Clear
            </button>
          </div>
          <div className="choices">
            {items.map(({ job: j, selected, reason }, i) => (
              <div key={i} className="pickrow">
                <label className="check">
                  <input
                    type="checkbox"
                    checked={selected}
                    disabled={locked}
                    onChange={() => change(i, { selected: !selected })}
                  />
                  <span>
                    <strong>{j.company}</strong> · {j.title}
                    <small>
                      {reason} · {latest(j)?.kind} · {j.stage}
                    </small>
                  </span>
                </label>
                <details>
                  <summary>Review</summary>
                  <Timeline job={j} />
                  {(["company", "title"] as const).map((k) => (
                    <label key={k}>
                      {k === "company" ? "Company" : "Role"}
                      <input
                        maxLength={240}
                        value={j[k]}
                        onChange={(e) =>
                          change(i, { job: { ...j, [k]: e.target.value } })
                        }
                      />
                    </label>
                  ))}
                  <label>
                    Stage
                    <select
                      value={j.stage}
                      onChange={(e) =>
                        change(i, {
                          job: { ...j, stage: e.target.value as Job["stage"] },
                        })
                      }
                    >
                      {stages.map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                  {j.version > 0 && (
                    <p>
                      Check this match. Closing it completes pending reminders.
                    </p>
                  )}
                </details>
              </div>
            ))}
          </div>
          {duplicate && (
            <p>Select one update per existing application at a time.</p>
          )}
          <button
            className="primary confirmImport"
            disabled={
              locked ||
              duplicate ||
              !chosen.length ||
              chosen.some((x) => !x.job.title.trim() || !x.job.company.trim())
            }
            onClick={() => save(chosen.map((x) => x.job))}
          >
            Import {chosen.length} {chosen.length === 1 ? "entry" : "entries"}
          </button>
        </>
      )}
    </div>
  );
}
