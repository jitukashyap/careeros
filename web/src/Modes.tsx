import { useState } from "react";
import { hosted } from "./store";
import { market } from "./jobs";
import { feed } from "./rolesFeed";
import { Guide } from "./guide";
import { Plan } from "./Plan";
import { checklist, summaryFor } from "./plan";
import type { Fit } from "./fit";
const guides = {
  Basic: [
    "Choose a job description and résumé, or compare roles with a single résumé. Run Compare to check the evidence locally.",
    "Open Free on-device AI plan in the report. Read the skill labels and correct mistakes. No key is needed.",
    "Select Generate free plan. Approve a model download only if you have space. If unsupported, copy the prompt and paste it into your preferred chat yourself.",
  ],
  Community: [
    "On the private site, run a comparison with the skills you want to research.",
    "Choose Check public job trends. CareerOS checks cached public postings for skills in common. Your résumé stays on this device.",
    "Review the sample size before prioritizing a skill. If shared AI is enabled, edit the summary and send it for a free plan. Otherwise use Basic for a plan.",
  ],
  Personal: [
    "Use the private site and create a personal OpenRouter API key at openrouter.ai/keys. Keep it private.",
    "Compare your documents. Review the proposed summary and remove anything private. Enter your key in the password field only.",
    "Select Send summary for free plan. CareerOS forwards the key for this request and clears the field. If free capacity runs out, retry later or switch to Basic.",
  ],
  Offline: [
    "Download the offline checker while connected. Open the saved HTML file in your browser after disconnecting.",
    "Paste the job description, correct the comma-separated skills and paste résumé text. Select Compare résumé, then Clear text when finished.",
    "For PDFs, use the open CareerOS tab with a local file. Only an already installed model can generate a plan here. The standalone checker is text-only. Other workspace features can still sync while online.",
  ],
};
export const modes = ["Basic", "Community", "Personal", "Offline"] as const;
export type Mode = (typeof modes)[number];
export function initialMode() {
  try {
    return (
      modes.find((m) => m === localStorage.getItem("career-review")) || "Basic"
    );
  } catch {
    return "Basic";
  }
}
export function Modes({
  mode,
  change,
}: {
  mode: Mode;
  change: (m: Mode) => void;
}) {
  return (
    <div className="modes">
      <div className="rail">
        {modes.map((m) => (
          <button key={m} aria-pressed={m === mode} onClick={() => change(m)}>
            {m}
          </button>
        ))}
      </div>
      <p>
        {mode === "Basic"
          ? "Free local comparison and an optional on-device AI plan. No key needed."
          : mode === "Community"
            ? "Compare skills with public openings. Your résumé stays on this device."
            : mode === "Personal"
              ? "Optional OpenRouter review with your own key. You approve the text first."
              : "Use pasted text or local PDFs. For a fully disconnected text check, download the tool and open it in your browser."}
      </p>
      <Guide title={"How to use " + mode} steps={guides[mode]} />
      {mode === "Personal" && (
        <a
          className="plainLink"
          href="https://openrouter.ai/keys"
          target="_blank"
          rel="noreferrer"
        >
          Manage OpenRouter keys
        </a>
      )}
      {mode === "Offline" && (
        <a className="plainLink" href="/careeros-offline.html" download>
          Download offline checker
        </a>
      )}
    </div>
  );
}
export function Review({
  mode,
  shared,
  r,
  overview,
  reports,
  focusIndex,
  terms,
}: {
  mode: Mode;
  shared: boolean;
  r?: Fit;
  overview?: string;
  reports?: Fit[];
  focusIndex?: number;
  terms?: string[];
}) {
  const [note, tell] = useState(""),
    [busy, wait] = useState(false);
  const initial = overview ?? summaryFor(r!);
  const [choice, pick] = useState(
    focusIndex ?? reports?.findIndex((x) => x.rows.length) ?? 0,
  );
  const steps = checklist(r ?? reports![choice]);
  async function benchmark() {
    wait(true);
    try {
      const sample = market(
        (await feed()).jobs,
        terms ?? r!.rows.map((x) => x.term),
      );
      tell(
        sample.count
          ? "In " +
              sample.count +
              " listings sharing at least one requirement, the most common skills were " +
              sample.skills
                .map(([term, n]) => term + " (" + n + ")")
                .join(", ") +
              ". This sample includes cached listings."
          : "No comparable listings right now.",
      );
    } catch {
      tell(
        "Could not reach job feeds. Your local comparison is still available.",
      );
    } finally {
      wait(false);
    }
  }

  const available =
    mode === "Basic" ||
    mode === "Offline" ||
    (hosted && (mode === "Personal" || shared));
  return (
    <div className="reviewBox">
      {(mode === "Basic" || mode === "Offline") && steps.length > 0 && (
        <div className="checkPlan">
          <h3>Next steps · rule-based</h3>
          {reports && (
            <label>
              Plan for
              <select
                value={choice}
                onChange={(e) => pick(Number(e.target.value))}
              >
                {reports.map((item, i) => (
                  <option key={i} value={i} disabled={!item.rows.length}>
                    Role {"ABCDE"[i]} ·{" "}
                    {item.rows.length ? item.focus : "Unscored"}
                  </option>
                ))}
              </select>
            </label>
          )}
          <ol>
            {steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
      )}
      {mode === "Community" && (
        <>
          <h3>Community benchmark</h3>
          <button
            className="control"
            disabled={busy || !hosted}
            onClick={benchmark}
          >
            Check public job trends
          </button>
          <p role="status">{busy ? "Checking listings…" : note}</p>
          {!shared && (
            <p>
              Shared AI is disconnected. Switch to Basic for a free on-device
              plan.
            </p>
          )}
        </>
      )}
      {available ? (
        <Plan key={mode + initial} initial={initial} mode={mode} />
      ) : (
        !hosted && (
          <p>
            Online reviews are available on the private site. Choose Basic for a
            local plan.
          </p>
        )
      )}
    </div>
  );
}
