import { useContext } from "react";
import { OpenAIAvailable } from "./Providers";
import { plainDraft } from "./writing";
import { useState, useEffect, useRef } from "react";
import { Sparkles, Copy } from "lucide-react";
import { checkModel, generate, planPrompt, type Availability } from "./plan";
import type { Mode } from "./Modes";
export function Plan({ initial, mode }: { initial: string; mode: Mode }) {
  const openaiAvailable = useContext(OpenAIAvailable);
  const [usePaid, selectPaid] = useState(false),
    [confirmed, confirm] = useState(false);
  const paid = mode === "Personal" && openaiAvailable && usePaid;
  const local = mode === "Basic" || mode === "Offline";
  const [status, setStatus] = useState<Availability | "checking">(
      local ? "checking" : "unavailable",
    ),
    [summary, edit] = useState(initial),
    [key, enter] = useState(""),
    [busy, wait] = useState(""),
    [message, tell] = useState(""),
    [answer, show] = useState(""),
    [manual, expand] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    let live = true;
    if (local)
      checkModel().then((s) => {
        if (live) setStatus(s);
      });
    return () => {
      live = false;
      controller.current?.abort();
    };
  }, [local]);
  const canDownload =
    mode === "Basic" && (status === "downloadable" || status === "downloading");
  const ready = !local || status === "available" || canDownload;
  function clear() {
    show("");
    tell("");
    expand(false);
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(planPrompt(summary));
      tell(
        "Prompt copied. Paste it in a chat you trust, then review before sending.",
      );
    } catch {
      expand(true);
      tell("Select and copy the prompt below.");
    }
  }
  async function run() {
    const c = new AbortController();
    controller.current = c;
    clear();
    wait(canDownload ? "Preparing the browser model…" : "Creating your plan…");
    try {
      let result: string;
      if (local) {
        result = await generate(summary, c.signal, (n) => {
          if (!c.signal.aborted)
            wait(
              n === 100
                ? "Creating your plan…"
                : "Downloading model · " + n + "%",
            );
        });
        setStatus("available");
      } else {
        const response = await fetch("/sync/review", {
          method: "POST",
          redirect: "error",
          signal: c.signal,
          headers: {
            "Content-Type": "application/json",
            "X-CareerOS-Review": "1",
          },
          body: JSON.stringify(
            paid
              ? { mode, summary, provider: "openai", confirmed }
              : { mode, summary, key: key.trim() },
          ),
        });
        if (!response.ok) {
          tell(
            paid
              ? "OpenAI review failed or the daily limit was reached. No fallback request was made."
              : response.status === 429
                ? "Free limit reached. Try again later or use Basic."
                : mode === "Personal" && [400, 401].includes(response.status)
                  ? "Check your OpenRouter key and try again."
                  : "Free review unavailable. Try Basic. No paid model was requested.",
          );
          return;
        }
        result = (await response.json()).answer;
      }
      if (!c.signal.aborted) show(plainDraft(result));
    } catch {
      if (!c.signal.aborted)
        tell(
          "Couldn’t create a plan. Your comparison is still here. Try again or copy the prompt.",
        );
    } finally {
      enter("");
      confirm(false);
      wait("");
      controller.current = null;
    }
  }
  return (
    <section className="aiPlan">
      <h3>
        <Sparkles /> {local ? "Free on-device AI plan" : mode + " AI plan"}
      </h3>
      {mode === "Personal" &&
        (openaiAvailable ? (
          <label>
            Provider
            <select
              value={paid ? "openai" : "openrouter"}
              disabled={!!busy}
              onChange={(e) => {
                selectPaid(e.target.value === "openai");
                enter("");
                confirm(false);
                clear();
              }}
            >
              <option value="openrouter">OpenRouter free</option>
              <option value="openai">OpenAI API (paid)</option>
            </select>
          </label>
        ) : (
          <p>OpenAI is off. The site owner can configure it separately.</p>
        ))}
      <p>
        {paid
          ? "Your edited summary will go to OpenAI through the private server. API charges apply. Five requests per UTC day at most."
          : local
            ? status === "checking"
              ? "Checking this browser…"
              : status === "available"
                ? "Ready on this device. No API key needed."
                : canDownload
                  ? "Your browser needs a model download first. It may use several GB of storage and data. Generation runs locally."
                  : mode === "Offline"
                    ? "No installed model is available. Your evidence report still works offline."
                    : "This browser can’t run the local model. Copy a ready-to-use prompt for a chat of your choice. Nothing is sent automatically."
            : "Only the summary you approve goes through CareerOS to OpenRouter and a free model provider. Remove personal details. Capacity varies."}
      </p>
      {(ready || mode !== "Offline") && (
        <>
          <label>
            Review the input · edit before use
            <textarea
              rows={4}
              disabled={!!busy}
              maxLength={9000}
              value={summary}
              onChange={(e) => {
                edit(e.target.value);
                confirm(false);
                clear();
              }}
            />
          </label>
          {paid && (
            <label>
              <input
                type="checkbox"
                checked={confirmed}
                disabled={!!busy}
                onChange={(e) => confirm(e.target.checked)}
              />
              I approve sending this summary and using paid API credits.
            </label>
          )}
          {mode === "Personal" && !paid && (
            <label>
              OpenRouter key · sent once through the private server and cleared
              after the request
              <input
                type="password"
                autoComplete="off"
                disabled={!!busy}
                value={key}
                onChange={(e) => enter(e.target.value)}
                placeholder="sk-or-…"
              />
            </label>
          )}
          <div className="actions">
            {ready && (
              <button
                className="primary"
                disabled={
                  !!busy ||
                  !summary.trim() ||
                  (mode === "Personal" && (paid ? !confirmed : !key.trim()))
                }
                onClick={run}
              >
                {local
                  ? canDownload
                    ? "Download model and create plan"
                    : "Generate free plan"
                  : paid
                    ? "Send to OpenAI"
                    : "Send summary for free plan"}
              </button>
            )}
            {busy ? (
              <button
                className="control"
                onClick={() => controller.current?.abort()}
              >
                Cancel
              </button>
            ) : (
              mode !== "Offline" && (
                <button
                  className="control"
                  disabled={!summary.trim()}
                  onClick={copy}
                >
                  <Copy />
                  Copy AI prompt
                </button>
              )
            )}
          </div>
          {manual && (
            <textarea
              aria-label="Prompt to copy"
              rows={6}
              readOnly
              onFocus={(e) => e.target.select()}
              value={planPrompt(summary)}
            />
          )}
          <div role="status" className="preline">
            {busy || message}
            {answer && (
              <>
                <h3>Suggested actions</h3>
                {answer}
                <p>
                  Verify each point against the original documents. No changes
                  have been saved.
                </p>
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
