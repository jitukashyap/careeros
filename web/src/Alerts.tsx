import { useEffect, useState } from "react";
import { Bell, CalendarDays } from "lucide-react";
import { alertsDue, saveCalendar } from "./calendar";
import type { Task } from "./model";
const opt = "careeros-notifications",
  delivered = "careeros-delivered";
function preference() {
  try {
    return (
      "Notification" in window &&
      Notification.permission === "granted" &&
      localStorage.getItem(opt) === "on"
    );
  } catch {
    return false;
  }
}
export function useAlerts(tasks: Task[] | undefined, now: number) {
  const [active, set] = useState(preference),
    [issue, status] = useState("");
  async function toggle() {
    try {
      if (!active && (await Notification.requestPermission()) !== "granted") {
        status("Notifications are off. Check this site’s browser permissions.");
        return;
      }
      localStorage.setItem(opt, active ? "off" : "on");
      set(!active);
      status("");
    } catch {
      status(
        "This browser can’t show alerts. Use the calendar download instead.",
      );
    }
  }
  useEffect(() => {
    if (!active || !tasks || !preference()) return;
    try {
      const seen = new Set<string>(
        JSON.parse(localStorage.getItem(delivered) ?? "[]"),
      );
      const due = alertsDue(tasks, now, seen);
      if (!due.length) return;
      const note = new Notification("CareerOS", {
        body:
          due.length === 1
            ? "A follow-up is due."
            : due.length + " follow-ups are due.",
        tag: "careeros-due",
      });
      note.onclick = () => {
        window.focus();
        note.close();
      };
      for (const t of due) seen.add(t.id + "/" + t.version);
      localStorage.setItem(delivered, JSON.stringify([...seen].slice(-5000)));
    } catch {
      set(false);
      status(
        "This browser can’t show alerts. You can still download reminders.",
      );
    }
  }, [tasks, now, active]);
  return { active, toggle, issue };
}
export function ReminderTools({
  tasks,
  alerts,
}: {
  tasks: Task[];
  alerts: ReturnType<typeof useAlerts>;
}) {
  return (
    <section className="reminderTools">
      <div>
        <h2>Follow-up alerts</h2>
        <p>
          Browser alerts work while CareerOS is open. Calendar files include
          reminder titles and times. Import the file into your calendar to get
          alerts when the site is closed.
        </p>
        {alerts.issue && <p role="status">{alerts.issue}</p>}
      </div>
      <div className="tools">
        {"Notification" in window && (
          <button
            className="control"
            aria-pressed={alerts.active}
            onClick={alerts.toggle}
          >
            <Bell />
            {alerts.active
              ? "Turn off browser alerts"
              : "Enable browser alerts"}
          </button>
        )}
        <button
          className="control"
          disabled={!tasks.some((t) => !t.done)}
          onClick={() => saveCalendar(tasks)}
        >
          <CalendarDays />
          Download open reminders (.ics)
        </button>
      </div>
    </section>
  );
}
