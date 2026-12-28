import { useState } from "react";
import { FileSearch, Download } from "lucide-react";
import { requirements, compareText, extractHighlights, pdfText } from "./coverage";
import { fileData } from "./store";
import type { State } from "./model";

function save(text: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([text], { type: "text/plain;charset=utf-8" }),
  );
  link.download = "CareerOS-highlights.txt";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 20000);
}
export function Match({ state }: { state: State }) {
  const [cv, setCV] = useState(""),
    [description, setJD] = useState(""),
    [terms, setTerms] = useState(""),
    [job, setJob] = useState(""),
    [working, setWorking] = useState(false),
    [message, report] = useState(""),
    [draft, revise] = useState("");
  const [analysis, show] = useState<ReturnType<typeof compareText>>();
  function clear() {
    show(undefined);
    revise("");
    report("");
  }
  function choose(text: string) {
    clear();
    setJD(text);
    setTerms(requirements(text).join(", "));
  }
  async function extract(file: Promise<Blob>) {
    clear();
    setWorking(true);
    try {
      setCV(await pdfText(await file));
      report("Check the extracted lines before matching.");
    } catch {
      setCV("");
      report(
        "Couldn’t read this PDF. Paste selectable text or try an unlocked résumé up to 3 MB and 15 pages.",
      );
    } finally {
      setWorking(false);
    }
  }
  const selected = [
    ...new Map(
      terms
        .split(/[,\n]/)
        .map((x) => x.trim())
        .filter((x) => x)
        .map((x) => [x.toLowerCase(), x]),
    ).values(),
  ];
  return (
    <section className="match pane">
      <h2>
        <FileSearch /> Match a résumé to a role
      </h2>
      <p>
        Text analysis runs in this browser. Pasted text and drafts disappear
        when you leave this tab. No AI service receives them.
      </p>
      <div className="matchGrid">
        <div>
          <label>
            Job description
            <select
              value={job}
              onChange={(e) => {
                setJob(e.target.value);
                choose(
                  state.jobs.find((j) => j.id === e.target.value)
                    ?.description ?? "",
                );
              }}
            >
              <option value="">Paste a description</option>
              {state.jobs
                .filter((j) => !j.archived)
                .map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.company} · {j.title}
                    {j.description ? "" : " · needs description"}
                  </option>
                ))}
            </select>
          </label>
          <textarea
            aria-label="Job description text"
            rows={7}
            maxLength={40000}
            value={description}
            onChange={(e) => choose(e.target.value)}
            placeholder="Paste the requirements from the job posting…"
          />
        </div>
        <div>
          <label>
            Résumé source
            <select
              value=""
              disabled={working}
              onChange={(e) => {
                if (e.target.value) extract(fileData(e.target.value));
              }}
            >
              <option value="">Use a saved PDF or paste text</option>
              {state.docs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
          <textarea
            aria-label="Résumé text"
            disabled={working}
            rows={7}
            maxLength={60000}
            value={cv}
            onChange={(e) => {
              clear();
              setCV(e.target.value);
            }}
            placeholder="Paste your résumé here or choose a local PDF below…"
          />
          <label className="link">
            Read a PDF from this device
            <input
              className="sr"
              type="file"
              accept=".pdf"
              disabled={working}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) extract(Promise.resolve(file));
                e.target.value = "";
              }}
            />
          </label>
        </div>
      </div>
      <label>
        Skills to check · edit the suggestions, separated by commas
        <textarea
          rows={2}
          maxLength={1200}
          placeholder="Java, Spring Boot, Kafka, partner integrations"
          value={terms}
          onChange={(e) => {
            clear();
            setTerms(e.target.value);
          }}
        />
      </label>
      <div role="status">{working ? "Reading PDF…" : message}</div>
      <div className="tools">
        <button
          className="primary"
          disabled={
            working || !selected.length || !cv.trim() || selected.length > 60
          }
          onClick={() => {
            show(compareText(cv, selected));
            revise(extractHighlights(cv, selected).join("\n"));
          }}
        >
          Check coverage
        </button>
        <button
          className="control"
          disabled={working}
          onClick={() => {
            setJob("");
            choose("");
            setCV("");
          }}
        >
          Clear text
        </button>
        {selected.length > 60 && <span>Choose up to 60 skills.</span>}
      </div>
      {analysis && (
        <div className="matchResult" aria-live="polite">
          <h3>
            {analysis.percent}% keyword coverage · {analysis.matched.length} of{" "}
            {analysis.hits.length} found
          </h3>
          <progress
            value={analysis.matched.length}
            max={analysis.hits.length}
          />
          <p>
            This counts terms and known synonyms. Check each line for context
            and experience level.
          </p>
          {!!analysis.missing.length && (
            <p>
              <strong>No matching line found</strong> ·{" "}
              {analysis.missing.map((x) => x.term).join(", ")}
            </p>
          )}
          {analysis.matched.map((h) => (
            <div className="evidence" key={h.term}>
              <strong>{h.term}</strong>
              <span>{h.line}</span>
            </div>
          ))}
          {!!analysis.matched.length && (
            <>
              <label>
                Tailored highlights · edit before downloading
                <textarea
                  rows={7}
                  value={draft}
                  onChange={(e) => revise(e.target.value)}
                />
              </label>
              <button
                className="control"
                disabled={!draft.trim()}
                onClick={() => save(draft)}
              >
                <Download /> Download highlights
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
