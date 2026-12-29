import { useEffect, useState } from "react";
import { request } from "./cloud";
import { hosted } from "./store";
import { googleEvent } from "./calendar";
import type { Task } from "./model";
export function EmailOptions({ tasks }: { tasks: Task[] }) {
  const [settings, set] = useState<{ enabled: boolean; available: boolean }>(),
    [msg, tell] = useState(""),
    [busy, wait] = useState(false),
    [id, choose] = useState("");
  const upcoming = tasks.filter(
    (t) => !t.done && Date.parse(t.due) > Date.now(),
  );
  const task = upcoming.find((t) => t.id === id) ?? upcoming[0];
  useEffect(() => {
    if (hosted)
      request("reminder-email")
        .then((r) => r.json())
        .then(set)
        .catch(() => tell("Email settings unavailable. Try reloading."));
  }, []);
  async function toggle() {
    wait(true);
    tell("");
    try {
      const res = await request("reminder-email", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CareerOS-Settings": "1",
        },
        body: JSON.stringify({ enabled: !settings?.enabled }),
      });
      set(await res.json());
      tell("Email setting saved.");
    } catch {
      tell("Could not save this setting. Try again.");
    } finally {
      wait(false);
    }
  }
  return (
    <section className="emailOptions">
      <h3>Email reminders</h3>
      {settings && (settings.available || settings.enabled) && (
        <>
          <p>
            Send a generic email to your account for new due reminders at the
            next mailbox sync. Delivery can be delayed. Checks cover the last 24
            hours and pause when sync stops.
          </p>
          <button className="control" disabled={busy} onClick={toggle}>
            {settings.enabled
              ? "Turn off email reminders"
              : "Enable email reminders"}
          </button>
        </>
      )}
      {settings && !settings.available && (
        <p>
          Direct email is not configured. You can use Google Calendar for email
          alerts.
        </p>
      )}
      {msg && <p role="status">{msg}</p>}
      <details open={!!task}>
        <summary>Set up a Google Calendar email alert</summary>
        {task ? (
          <>
            <label>
              Upcoming reminder
              <select value={task.id} onChange={(e) => choose(e.target.value)}>
                {upcoming.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} · {new Date(t.due).toLocaleString()}
                  </option>
                ))}
              </select>
            </label>
            <p>
              Only the time and a generic title go to Google when you open the
              event. Choose Add notification, select Email, set the lead time
              and save. Later edits here won’t update the calendar copy.
            </p>
            <a
              className="plainLink"
              href={googleEvent(task)}
              target="_blank"
              rel="noreferrer"
            >
              Open event in Google Calendar
            </a>
          </>
        ) : (
          <p>Save a future reminder to create a calendar event.</p>
        )}
      </details>
    </section>
  );
}
