export function mailReady(env) {
  return !!(env.RESEND_API_KEY && env.REMINDER_FROM && env.TRACKER_OWNER);
}
export async function mailPreference(req, env, visitor, reply) {
  const db = env.DB,
    address = env.TRACKER_OWNER.toLowerCase();
  if (req.method === "POST") {
    if (
      req.headers.get("Origin") !== new URL(req.url).origin ||
      req.headers.get("X-CareerOS-Settings") !== "1" ||
      !req.headers.get("Content-Type")?.startsWith("application/json")
    )
      return reply({}, 403);
    const { enabled } = await req.json();
    if (typeof enabled !== "boolean") return reply({}, 400);
    if (enabled) {
      if (!mailReady(env)) return reply({}, 503);
      await db
        .prepare(
          "INSERT INTO reminder_preferences(member,enabled_at,address) VALUES(?,?,?) ON CONFLICT(member) DO UPDATE SET enabled_at=excluded.enabled_at,address=excluded.address WHERE address<>excluded.address",
        )
        .bind(visitor, Date.now(), address)
        .run();
    } else
      await db
        .prepare("DELETE FROM reminder_preferences WHERE member=?")
        .bind(visitor)
        .run();
  } else if (req.method !== "GET") return reply({}, 405);
  const subscription = await db
    .prepare(
      "SELECT enabled_at FROM reminder_preferences WHERE member=? AND address=?",
    )
    .bind(visitor, address)
    .first();
  return reply({ available: mailReady(env), enabled: !!subscription });
}
// Deliver one generic message for outstanding reminders. Never send job or task text.
export async function dispatchMail(env, now = Date.now()) {
  if (!mailReady(env)) return { sent: false };
  const db = env.DB,
    address = env.TRACKER_OWNER.toLowerCase();
  const sub = await db
    .prepare(
      "SELECT p.member,p.enabled_at,w.body FROM reminder_preferences p JOIN workspace w ON w.member=p.member WHERE p.address=? ORDER BY p.enabled_at DESC LIMIT 1",
    )
    .bind(address)
    .first();
  if (!sub) return { sent: false };
  const { tasks, jobs } = JSON.parse(sub.body);
  const active = new Set(
    jobs.filter((j) => !j.archived && j.stage !== "Closed").map((j) => j.id),
  );
  const { results } = await db
    .prepare("SELECT task,due FROM reminder_receipts WHERE member=? AND due>=?")
    .bind(sub.member, now - 86400000)
    .all();
  const seen = new Set(results.map((r) => r.task + "/" + r.due));
  const due = tasks
    .map((t) => ({ ...t, due: Date.parse(t.due) }))
    .filter(
      (t) =>
        !t.done &&
        active.has(t.job) &&
        t.due > sub.enabled_at &&
        t.due > now - 86400000 &&
        t.due <= now &&
        !seen.has(t.id + "/" + t.due),
    )
    .sort((a, b) => a.due - b.due || a.id.localeCompare(b.id))
    .slice(0, 50);
  if (!due.length) return { sent: false };
  const first = due[0];
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
    headers: {
      Authorization: "Bearer " + env.RESEND_API_KEY,
      "Content-Type": "application/json",
      "Idempotency-Key": "career/" + first.id + "/" + first.due,
    },
    body: JSON.stringify({
      from: env.REMINDER_FROM,
      to: [address],
      subject: "CareerOS follow-up due",
      text: "You have a follow-up due. Open Reminders in CareerOS to review it. You can turn off these emails there.",
    }),
  });
  if (!response.ok || !(await response.json()).id)
    throw Error("Mail unavailable");
  // The opt-in check prevents an in-flight send from restoring data after erasure.
  await db.batch([
    db
      .prepare("DELETE FROM reminder_receipts WHERE due<=?")
      .bind(now - 86400000),
    db
      .prepare(
        "INSERT OR IGNORE INTO reminder_receipts(member,task,due) SELECT p.member,json_extract(j.value,'$.id'),json_extract(j.value,'$.due') FROM reminder_preferences p,json_each(?) j WHERE p.member=? AND p.enabled_at=?",
      )
      .bind(
        JSON.stringify(due.map((t) => ({ id: t.id, due: t.due }))),
        sub.member,
        sub.enabled_at,
      ),
  ]);
  return { sent: true };
}
