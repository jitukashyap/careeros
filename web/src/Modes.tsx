import { useState } from "react";
import { hosted } from "./store";
import { market } from "./jobs";
import { feed } from "./rolesFeed";
import type { Fit } from "./fit";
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
          ? "Compare text and PDFs on this device. No AI key needed."
          : mode === "Community"
            ? "Compare skills with public openings. Your résumé stays on this device."
            : mode === "Personal"
              ? "Optional OpenRouter review with your own key. You approve the text first."
              : "Use pasted text or local PDFs. For a fully disconnected text check, download the tool and open it in your browser."}
      </p>
      {mode === "Offline" && (
        <a className="plainLink" href="/careeros-offline.html" download>
          Download offline checker ↓
        </a>
      )}
    </div>
  );
}
export function Review({
  mode,
  r,
  shared,
}: {
  mode: Mode;
  r: Fit;
  shared: boolean;
}) {
  const [key, enter] = useState(""),
    [note, tell] = useState(""),
    [ai, say] = useState(""),
    [busy, wait] = useState(false);
  const [summary, edit] = useState(
    r.focus +
      " résumé\n" +
      r.rows
        .map(
          (x) =>
            x.level +
            " · " +
            x.term +
            " · " +
            (x.quality === 1
              ? "demonstrated"
              : x.quality
                ? "mentioned"
                : "missing evidence"),
        )
        .join("\n"),
  );
  async function benchmark() {
    wait(true);
    try {
      const sample = market(
        (await feed()).jobs,
        r.rows.map((x) => x.term),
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
  async function coach() {
    wait(true);
    say("");
    try {
      if (mode === "Offline") {
        const model = (window as any).LanguageModel;
        if (!model || (await model.availability()) !== "available") {
          say(
            "No installed browser model available. Your local report works without it.",
          );
          return;
        }
        const session = await model.create();
        try {
          say(
            await session.prompt(
              "Suggest three résumé edits based on these labels. Never invent experience.\n" +
                summary,
            ),
          );
        } finally {
          session.destroy();
        }
        return;
      }
      const response = await fetch("/sync/review", {
        method: "POST",
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          "X-CareerOS-Review": "1",
        },
        body: JSON.stringify({ mode, summary, key }),
      });
      if (!response.ok) {
        say(
          response.status === 429
            ? "Free limit reached. Try later."
            : response.status === 401
              ? "Check your OpenRouter key."
              : "Free review unavailable. No paid model was requested.",
        );
        return;
      }
      say((await response.json()).answer);
    } catch {
      say("Review unavailable. Your local report is still available.");
    } finally {
      enter("");
      wait(false);
    }
  }
  if (mode === "Basic") return null;
  return (
    <div className="reviewBox">
      <h3>{mode} review</h3>
      {mode === "Community" && (
        <>
          <button
            className="control"
            disabled={busy || !hosted}
            onClick={benchmark}
          >
            Check public job trends
          </button>
          <p>{note}</p>
          {!shared && (
            <p>
              Shared AI is not connected. Public job trends use no AI credits.
            </p>
          )}
        </>
      )}
      {(mode === "Offline" || (hosted && (mode === "Personal" || shared))) && (
        <>
          <p>
            {mode === "Offline"
              ? "Optional extra suggestions use an installed browser model."
              : "Only the edited summary below goes through CareerOS to OpenRouter and a free model provider. Remove personal details. Free capacity varies."}
          </p>
          <label>
            Review summary
            <textarea
              rows={5}
              value={summary}
              maxLength={9000}
              onChange={(e) => edit(e.target.value)}
            />
          </label>
          {mode === "Personal" && (
            <label>
              OpenRouter key · forwarded once through the private server, then
              cleared
              <input
                type="password"
                autoComplete="off"
                value={key}
                onChange={(e) => enter(e.target.value)}
                placeholder="sk-or-…"
              />
            </label>
          )}
          <button
            className="control"
            disabled={busy || !summary.trim() || (mode === "Personal" && !key)}
            onClick={coach}
          >
            {mode === "Offline"
              ? "Try on-device AI"
              : "Send summary for free review"}
          </button>
        </>
      )}
      {!hosted && mode !== "Offline" && (
        <p>Online reviews are available on the private site.</p>
      )}
      <div role="status" className="preline">
        {busy ? "Checking…" : ai}
      </div>
    </div>
  );
}
