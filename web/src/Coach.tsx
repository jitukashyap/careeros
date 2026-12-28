import { useState } from "react";
import { reviewAnswer } from "./reviewAnswer";
import type { Job } from "./model";
type Drafts = Record<string, string>;
export function Coach({
  job,
  text,
  index,
  answers,
  update,
}: {
  job: Job;
  text: string;
  index: number;
  answers: Drafts;
  update: (a: Drafts) => void;
}) {
  const review = reviewAnswer(job, index, text);
  const [open, show] = useState(false);
  const key = "followup:" + index;
  return (
    <div className="coach">
      <button
        className="control"
        aria-expanded={open}
        disabled={!text.trim()}
        onClick={() => show(!open)}
      >
        {open ? "Hide review" : "Review my answer"}
      </button>
      {open && text.trim() && (
        <div className="feedback">
          <h3>Follow-up question</h3>
          <p>{review.next}</p>
          <label>
            Follow-up answer
            <textarea
              value={answers[key] ?? ""}
              maxLength={750}
              rows={3}
              onChange={(e) =>
                update({
                  ...answers,
                  [key]: e.target.value,
                  ["prompt:" + index]: review.next,
                })
              }
            />
          </label>
          {answers[key] && answers["prompt:" + index] !== review.next && (
            <p>
              Your draft answered an earlier question ·{" "}
              {answers["prompt:" + index]}
            </p>
          )}
          <p>
            {review.found.length
              ? "Wording detected · " + review.found.join(", ")
              : "Try a concrete example."}{" "}
            {review.long
              ? "This is over two minutes at 130 words per minute. Lead with the main point."
              : ""}
          </p>
          <small>
            Local wording checks can miss context. Check facts and technical
            accuracy yourself.
          </small>
        </div>
      )}
    </div>
  );
}
export function Debrief({
  answers,
  update,
}: {
  answers: Drafts;
  update: (a: Drafts) => void;
}) {
  const [round, pick] = useState("1");
  return (
    <details className="debrief">
      <summary>Interview rounds and notes</summary>
      <label className="rolepicker">
        Interview round
        <select value={round} onChange={(e) => pick(e.target.value)}>
          {Array.from({ length: 8 }, (_, i) => (
            <option key={i} value={i + 1}>
              Round {i + 1}
              {answers["round:" + (i + 1)] ? " · notes added" : ""}
            </option>
          ))}
        </select>
      </label>
      <label>
        Questions, feedback and next steps
        <textarea
          rows={5}
          maxLength={1600}
          value={answers["round:" + round] ?? ""}
          placeholder="Date, round type, what they asked, what to revisit and your next step…"
          onChange={(e) =>
            update({ ...answers, ["round:" + round]: e.target.value })
          }
        />
      </label>
      <p>Save answers to keep your notes with this role.</p>
    </details>
  );
}
