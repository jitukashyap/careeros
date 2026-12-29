import type { Task } from "./model.ts";
const stamp = (d: Date) =>
  d.toISOString().slice(0, 19).replace(/[-:]/g, "") + "Z";
function escapeText(s: string) {
  return s
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\n|\r/g, "\\n")
    .replace(/([,;])/g, "\\$1");
}
function fold(s: string) {
  let result = "",
    count = 0;
  const encoder = new TextEncoder();
  for (const c of s) {
    const size = encoder.encode(c).length;
    if (count + size > 75) {
      result += "\r\n ";
      count = 1;
    }
    result += c;
    count += size;
  }
  return result;
}
export function calendar(tasks: Task[], now = new Date()) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//CareerOS//Reminders//EN",
    "CALSCALE:GREGORIAN",
  ];
  for (const t of tasks.filter((t) => !t.done)) {
    if (!/^[a-f0-9-]{36}$/i.test(t.id) || !Number.isSafeInteger(t.version))
      throw Error("Invalid reminder");
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + t.id + "@careeros.invalid",
      "DTSTAMP:" + stamp(now),
      "SEQUENCE:" + t.version,
      "DTSTART:" + stamp(new Date(t.due)),
      "DURATION:PT15M",
      "SUMMARY:" + escapeText(t.title),
      "CLASS:PRIVATE",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "DESCRIPTION:CareerOS follow-up",
      "TRIGGER:-PT10M",
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR", "");
  return lines.map(fold).join("\r\n");
}
export function saveCalendar(tasks: Task[]) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([calendar(tasks)], { type: "text/calendar;charset=utf-8" }),
  );
  a.download = "CareerOS-reminders.ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
}
export function alertsDue(tasks: Task[], now: number, seen: Set<string>) {
  return tasks.filter(
    (t) =>
      !t.done && Date.parse(t.due) <= now && !seen.has(t.id + "/" + t.version),
  );
}
export function googleEvent(task: Task) {
  const time = Date.parse(task.due);
  return (
    "https://calendar.google.com/calendar/render?" +
    new URLSearchParams({
      action: "TEMPLATE",
      text: "CareerOS follow-up",
      dates: stamp(new Date(time)) + "/" + stamp(new Date(time + 900000)),
    })
  );
}
