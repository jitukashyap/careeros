// This module follows the shared response helpers in the deployment bundle.
const idOK = (x) => typeof x === "string" && /^[a-f0-9-]{36}$/i.test(x);
function validState(s, old, stages) {
  if (
    !s ||
    typeof s.name !== "string" ||
    !Array.isArray(s.jobs) ||
    !Array.isArray(s.tasks) ||
    !Array.isArray(s.history) ||
    !Array.isArray(s.docs) ||
    !Array.isArray(s.submissions) ||
    s.jobs.length > 2000 ||
    s.docs.length > 20 ||
    s.tasks.length > 4000
  )
    return false;
  for (const list of [s.jobs, s.docs, s.tasks]) {
    if (
      new Set(list.map((x) => x.id)).size !== list.length ||
      !list.every((x) => idOK(x.id))
    )
      return false;
  }
  if (
    s.excluded !== undefined &&
    (!Array.isArray(s.excluded) ||
      s.excluded.some((id) => typeof id !== "string"))
  )
    return false;
  for (const job of s.jobs) {
    if (
      typeof job.archived !== "boolean" ||
      !Number.isSafeInteger(job.version) ||
      !Number.isFinite(Date.parse(job.created)) ||
      !Number.isFinite(Date.parse(job.updated))
    )
      return false;
    for (const [field, max] of Object.entries({
      contact: 240,
      referral: 240,
      offer: 1200,
      deadline: 10,
    })) {
      if (
        job[field] !== undefined &&
        (typeof job[field] !== "string" || job[field].length > max)
      )
        return false;
    }
    if (
      job.deadline &&
      (!/^\d{4}-\d\d-\d\d$/.test(job.deadline) ||
        !Number.isFinite(Date.parse(job.deadline)) ||
        new Date(job.deadline).toISOString().slice(0, 10) !== job.deadline)
    )
      return false;
    if (job.practice) {
      if (typeof job.practice !== "string" || job.practice.length > 24000)
        return false;
      const answers = JSON.parse(job.practice);
      if (
        !answers ||
        typeof answers !== "object" ||
        Array.isArray(answers) ||
        !Object.values(answers).every((a) => typeof a === "string")
      )
        return false;
    }
    if (job.url && !/^https?:\/\//i.test(job.url)) return false;
  }
  const jobs = new Map(s.jobs.map((j) => [j.id, j])),
    docs = new Set(s.docs.map((d) => d.id));
  if (
    !s.history.every(
      (h) =>
        jobs.has(h.job) &&
        Number.isFinite(Date.parse(h.at)) &&
        (h.stage === "Saved" || stages.has(h.stage)),
    )
  )
    return false;
  if (
    !s.docs.every(
      (d) =>
        typeof d.name === "string" &&
        d.name.length <= 512 &&
        d.size > 0 &&
        d.size <= 3145728,
    )
  )
    return false;
  if (
    !s.jobs.every(
      (j) =>
        [
          "company",
          "title",
          "location",
          "mode",
          "salary",
          "url",
          "description",
          "notes",
          "applied",
          "resume",
        ].every((k) => typeof j[k] === "string") &&
        (j.stage === "Saved" || stages.has(j.stage)) &&
        j.version > 0 &&
        (!j.resume || docs.has(j.resume)),
    )
  )
    return false;
  if (
    !s.tasks.every(
      (t) =>
        jobs.has(t.job) &&
        typeof t.title === "string" &&
        Number.isFinite(Date.parse(t.due)),
    )
  )
    return false;
  if (
    !s.submissions.every(
      (a) => docs.has(a.resume) && jobs.get(a.job)?.resume === a.resume,
    )
  )
    return false;
  if (
    !s.jobs.every(
      (j) =>
        !j.resume ||
        s.submissions.some((a) => a.job === j.id && a.resume === j.resume),
    )
  )
    return false;
  return (
    !old ||
    old.submissions.every(
      (a) =>
        !jobs.has(a.job) ||
        s.submissions.some(
          (b) =>
            a.job === b.job &&
            a.resume === b.resume &&
            a.snapshot === b.snapshot &&
            a.recorded === b.recorded,
        ),
    )
  );
}
async function sweep(env, member) {
  const q = env.DB.prepare(
    "SELECT object_key FROM object_cleanup WHERE member=? AND due<=? LIMIT 40",
  ).bind(member, Date.now());
  const { results } = await q.all();
  if (results.length) {
    await env.BUCKET.delete(results.map((r) => r.object_key));
    await env.DB.batch(
      results.map((r) =>
        env.DB.prepare(
          "DELETE FROM object_cleanup WHERE member=? AND object_key=?",
        ).bind(member, r.object_key),
      ),
    );
  }
}
export async function workspace(
  req,
  env,
  path,
  member,
  respond,
  common,
  allowedStages,
) {
  const db = env.DB,
    h = req.headers;
  const row = await db
    .prepare("SELECT * FROM workspace WHERE member=?")
    .bind(member)
    .first();
  const objects = row ? JSON.parse(row.objects) : {},
    revision = row?.revision ?? "new",
    before = row ? JSON.parse(row.body) : null;
  if (req.method === "GET") {
    if (path === "/sync/workspace") {
      await sweep(env, member).catch(() => {});
      return respond({
        revision,
        state: before,
        modified: row?.modified ?? null,
      });
    }
    const id = path.slice("/sync/files/".length);
    if (!idOK(id) || !Object.hasOwn(objects, id)) return respond({}, 404);
    const file = await env.BUCKET.get(objects[id]);
    if (!file) return respond({}, 404);
    return new Response(file.body, {
      headers: {
        ...common,
        "Content-Type": "application/pdf",
        "Content-Disposition": "attachment",
        "Content-Security-Policy": "sandbox",
      },
    });
  }
  if (
    path !== "/sync/workspace" ||
    req.method !== "POST" ||
    h.get("Origin") !== new URL(req.url).origin ||
    h.get("X-CareerOS-Workspace") !== "1"
  )
    return respond({}, 403);
  if (h.get("If-Match") !== revision) return respond({}, 409);
  if (Number(h.get("Content-Length")) > 5000000) return respond({}, 413);
  let body, file, state;
  try {
    if (h.get("Content-Type")?.startsWith("multipart/form-data")) {
      const data = await req.formData();
      body = data.get("state");
      file = data.get("pdf");
    } else if (h.get("Content-Type")?.startsWith("application/json"))
      body = await req.text();
    if (
      typeof body !== "string" ||
      new TextEncoder().encode(body).length > 1650000
    )
      return respond({}, 413);
    state = JSON.parse(body);
    if (!validState(state, before, allowedStages)) return respond({}, 400);
  } catch {
    return respond({}, 400);
  }
  const next = crypto.randomUUID(),
    now = new Date().toISOString(),
    keep = {},
    fresh = [];
  for (const doc of state.docs) {
    if (objects[doc.id]) {
      if (before.docs.find((d) => d.id === doc.id)?.size !== doc.size)
        return respond({}, 400);
      keep[doc.id] = objects[doc.id];
    } else fresh.push(doc);
  }
  if (fresh.length !== (file ? 1 : 0)) return respond({}, 400);
  const oldKeys = Object.keys(objects)
    .filter((id) => !keep[id])
    .map((id) => objects[id]);
  const enqueue = (key, due) =>
    db
      .prepare(
        "INSERT OR IGNORE INTO object_cleanup(member,object_key,due) VALUES(?,?,?)",
      )
      .bind(member, key, due);
  let upload;
  if (file) {
    if (
      file.size !== fresh[0].size ||
      (await file.slice(0, 5).text()) !== "%PDF-"
    )
      return respond({}, 400);
    upload = "pdf/" + encodeURIComponent(member) + "/" + next;
    await enqueue(upload, Date.now() + 86400000).run();
    await env.BUCKET.put(upload, await file.arrayBuffer());
    keep[fresh[0].id] = upload;
  }
  // A failed conditional update cannot enqueue any currently reachable PDF.
  const values = [next, body, JSON.stringify(keep), now, member];
  const cas = row
    ? db
        .prepare(
          "UPDATE workspace SET revision=?,body=?,objects=?,modified=? WHERE member=? AND revision=?",
        )
        .bind(...values, revision)
    : db
        .prepare(
          "INSERT OR IGNORE INTO workspace(revision,body,objects,modified,member) VALUES(?,?,?,?,?)",
        )
        .bind(...values);
  const ops = [cas];
  if (upload)
    ops.push(
      db
        .prepare(
          "DELETE FROM object_cleanup WHERE member=? AND object_key=? AND EXISTS (SELECT 1 FROM workspace WHERE member=? AND revision=?)",
        )
        .bind(member, upload, member, next),
    );
  for (const key of oldKeys)
    ops.push(
      db
        .prepare(
          "INSERT INTO object_cleanup(member,object_key,due) SELECT ?,?,0 WHERE EXISTS (SELECT 1 FROM workspace WHERE member=? AND revision=?)",
        )
        .bind(member, key, member, next),
    );
  const [result] = await db.batch(ops);
  if (!result.meta.changes) return respond({}, 409);
  if (oldKeys.length) await sweep(env, member).catch(() => {});
  return respond({ revision: next, modified: now });
}
