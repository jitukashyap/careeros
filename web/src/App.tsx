import { useAlerts, ReminderTools } from "./Alerts";
import { saveCalendar } from "./calendar";
import { Modes, initialMode, type Mode } from "./Modes";
import { Discover, defaultSearch } from "./Discover";
import type { Posting } from "./jobs";
import { Compass } from "lucide-react";
import { Match } from "./Match";
import React, { useEffect, useState, useRef, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  ChartNoAxesColumn,
  Scale,
  MessageCircleQuestion,
  RefreshCw,
  Columns3,
  List,
  Bell,
  Paperclip,
  Plus,
  Search,
  SlidersHorizontal,
  ChevronDown,
  Check,
  Clock3,
  MapPin,
  ExternalLink,
  Ellipsis,
  X,
  ArrowDownWideNarrow,
  BriefcaseBusiness,
  CalendarClock,
  FileText,
  Trash2,
  Download,
  Upload,
  Archive,
  PenLine,
  LayoutGrid,
  Bookmark,
  Send,
  MessagesSquare,
  Trophy,
  LogOut,
  Inbox,
  CalendarDays,
  CheckCircle2,
  Mail,
} from "lucide-react";
import "@fontsource-variable/inter/index.css";
import "./style.css";
import "./studio.css";
import {
  blank,
  stages,
  iso,
  uid,
  today,
  localDate,
  safeLink,
  type Stage,
  type Job,
  type State,
  type Task,
} from "./model";
import { ImportPanel, Timeline } from "./Import";
import { evidence, latest, review, needsAction, thread } from "./inbox";
import { Summary, Practice, Compare } from "./Dashboard";
import { type SyncInfo } from "./sync";
import * as db from "./store";
import { Brand, Logo } from "./Brand";
const pages = [
  "Applications",
  "Reminders",
  "Résumés",
  "Compare",
  "Practice",
  "Insights",
  "Discover",
];
const icons = [
  LayoutGrid,
  Bell,
  FileText,
  Scale,
  MessageCircleQuestion,
  ChartNoAxesColumn,
  Compass,
];
const stepIcons = [Bookmark, Send, MessagesSquare, Trophy, Archive];
const displayDate = (t: string) =>
  new Date(t.length === 10 ? t + "T12:00" : t).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
const time = (t: string) =>
  new Date(t).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
function relative(t: string) {
  const date = localDate(new Date(t)).slice(0, 10);
  const delta = Math.round((Date.parse(date) - Date.parse(today())) / 86400000);
  return delta === 0
    ? "Today"
    : delta === 1
      ? "Tomorrow"
      : delta === -1
        ? "Yesterday"
        : displayDate(t);
}
function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
    const prior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prior;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="surface">
        <div className="row modalHead">
          <h2>{title}</h2>
          <button type="button" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
const defaultFilters = { mode: "", company: "", stage: "", hasTask: false };
function App() {
  const [profile, setProfile] = useState<{
      name: string;
      email: string;
      community: boolean;
    }>(),
    [mode, switchMode] = useState(initialMode),
    [listing, chooseListing] = useState<
      Posting & { cv?: { name: string; text: string } }
    >(),
    [prefs, setPrefs] = useState(defaultSearch);
  function changeMode(m: Mode) {
    switchMode(m);
    try {
      localStorage.setItem("career-review", m);
    } catch {}
  }
  useEffect(() => {
    if (db.hosted)
      fetch("/sync/profile", { cache: "no-store", redirect: "error" })
        .then((r) => (r.ok ? r.json() : undefined))
        .then(setProfile)
        .catch(() => {});
  }, []);
  const [state, set] = useState<State | null>(),
    [error, err] = useState(""),
    [toast, notify] = useState(""),
    [busy, lock] = useState(false);
  const [cloud, report] = useState<SyncInfo>({}),
    [checking, waitForCloud] = useState(false),
    [offline, setOffline] = useState(false),
    [practiceId, practiceRole] = useState("");
  const syncing = useRef(false);
  const [legacy, oldData] = useState(""),
    [migration, showMigration] = useState("");
  useEffect(() => {
    if (db.hosted)
      db.legacySummary()
        .then(oldData)
        .catch(() => {});
  }, []);
  async function sync() {
    if (syncing.current) return;
    syncing.current = true;
    waitForCloud(true);
    try {
      const info = await db.pullMailbox();
      report(info);
      setOffline(false);
      set(await db.load());
    } catch {
      setOffline(true);
    } finally {
      syncing.current = false;
      waitForCloud(false);
    }
  }
  useEffect(() => {
    if (!db.hosted) return;
    const visible = () => {
      if (!document.hidden) sync();
    };
    document.addEventListener("visibilitychange", visible);
    const timer = setInterval(() => {
      if (!document.hidden) sync();
    }, 300000);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, []);
  const [page, nav] = useState(0),
    [query, search] = useState(""),
    [layout, switchLayout] = useState("list"),
    [tab, show] = useState("All"),
    [sort, sortBy] = useState("Last updated"),
    [filters, filter] = useState(defaultFilters);
  const [modal, open] = useState(""),
    [job, edit] = useState<Job>(blank),
    [task, change] = useState<Task>(),
    [expanded, expand] = useState(false),
    [drop, drag] = useState(""),
    [clock, tick] = useState(Date.now());
  const [confirm, ask] = useState<{
    title: string;
    note: string;
    act: () => Promise<unknown>;
  } | null>(null);
  const refresh = async () => {
    set(await db.load());
    err("");
  };
  useEffect(() => {
    refresh()
      .then(() => {
        if (db.hosted) sync();
      })
      .catch((e) => err(e.message));
    let timer = setInterval(() => tick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (toast) {
      let id = setTimeout(() => notify(""), 3200);
      return () => clearTimeout(id);
    }
  }, [toast]);
  const close = () => {
    if (!busy) {
      open("");
      err("");
      ask(null);
    }
  };
  async function run(
    f: () => Promise<unknown>,
    msg: string,
    after = () => {
      open("");
    },
  ) {
    if (busy) return;
    lock(true);
    err("");
    try {
      await f();
      await refresh();
      after();
      notify(msg);
      ask(null);
    } catch (e) {
      err((e as Error).message);
    } finally {
      lock(false);
    }
  }
  const request = (
    title: string,
    note: string,
    act: () => Promise<unknown>,
  ) => {
    ask({ title, note, act });
    open("Confirm");
  };
  function go(i: number) {
    close();
    nav(i);
    chooseListing(undefined);
    window.scrollTo(0, 0);
    practiceRole("");
    search("");
    filter(defaultFilters);
    show("All");
  }
  const alerts = useAlerts(state?.tasks, clock);
  if (!state)
    return (
      <div className="landing">
        <Logo />
        <h1>
          {error
            ? "Workspace unavailable"
            : state === null
              ? "Your job search, in one place."
              : "Opening workspace…"}
        </h1>
        {error ? (
          <>
            <p>{error}</p>
            <button className="primary" onClick={() => location.reload()}>
              Try again
            </button>
            {db.hosted && (
              <a href="/signin-with-chatgpt?return_to=%2F" target="_top">
                Sign in again
              </a>
            )}
          </>
        ) : state === null ? (
          <>
            <p>
              {new URLSearchParams(location.search).get("gmail") === "mismatch"
                ? "Gmail was not connected. Sign in again and choose the same Google account."
                : "Track applications, review email updates and follow up on time."}
            </p>
            <a className="primary button" href="/oauth2/authorization/career">
              Sign in or create an account
            </a>
          </>
        ) : null}
      </div>
    );
  const s = state;
  const displayName = profile?.name || (db.hosted ? "My profile" : s.name);
  const hasRealJobs = s.jobs.some((j) => !j.archived);
  const active = s.jobs.filter((j) => !j.archived && j.stage !== "Closed");
  const tasks = s.tasks
    .slice()
    .sort(
      (a, b) => Number(a.done) - Number(b.done) || a.due.localeCompare(b.due),
    );
  const next = (j: Job) => tasks.find((t) => !t.done && t.job === j.id);
  const matches = (str: string) =>
    str.toLowerCase().includes(query.trim().toLowerCase());
  const jobs = s.jobs
    .filter(
      (j) =>
        (tab === "Archived"
          ? j.archived
          : !j.archived &&
            (tab === "All" ||
              (tab === "Review"
                ? review(j)
                : tab === "Requests"
                  ? needsAction(j)
                  : tab === "Viewed"
                    ? latest(j)?.kind === "Viewed"
                    : (j.stage === "Closed") === (tab === "Closed")))) &&
        matches(
          [
            j.company,
            j.title,
            j.location,
            j.notes,
            ...evidence(j).flatMap((e) => [e.kind, e.source]),
          ].join(" "),
        ) &&
        (!filters.mode || j.mode === filters.mode) &&
        (!filters.stage || j.stage === filters.stage) &&
        (!filters.company || j.company === filters.company) &&
        (!filters.hasTask || next(j)),
    )
    .sort((a, b) =>
      sort === "Company"
        ? a.company.localeCompare(b.company)
        : sort === "Next reminder"
          ? (next(a)?.due ?? "z").localeCompare(next(b)?.due ?? "z")
          : sort === "Date added"
            ? b.created.localeCompare(a.created)
            : (latest(b)?.at ?? b.updated).localeCompare(
                latest(a)?.at ?? a.updated,
              ),
    );
  const due = tasks.filter((t) => !t.done && Date.parse(t.due) <= clock);
  const count = Object.values(filters).filter(Boolean).length;
  const patch = (x: Partial<Job>) => edit({ ...job, ...x });
  function details(j: Job) {
    edit(j);
    open("Job details");
  }
  function form(j = blank()) {
    edit(j);
    expand(false);
    open(j.version ? "Edit job" : "Add job");
  }
  function newTask(j?: Job, t?: Task) {
    if (t && !active.some((a) => a.id === t.job))
      return err("Restore the job to an active stage before rescheduling.");
    change(
      t || {
        id: uid(),
        version: 0,
        title: "",
        job: j?.id || active[0]?.id || "",
        due: new Date(Date.now() + 86400000).toISOString(),
        done: false,
      },
    );
    open(t ? "Edit reminder" : "Add reminder");
  }
  function move(j: Job, stage: Stage) {
    if (j.stage === stage) return;
    let update = {
      ...j,
      stage,
      applied:
        j.applied ||
        (!j.mail && stage !== "Saved" && stage !== "Closed" ? today() : ""),
    };
    if (stage === "Closed" && next(j))
      return request(
        "Close job",
        "This also completes open reminders for this job.",
        () => db.saveJob(update),
      );
    run(
      () => db.saveJob(update),
      "Moved to " + stage,
      () => {
        open("");
        show(stage === "Closed" ? "Closed" : "Active");
      },
    );
  }
  function fileChooser(attach: boolean) {
    return (
      <label className="button upload">
        <Upload />
        {attach ? "Upload PDF" : "Upload résumé"}
        <input
          className="sr"
          type="file"
          accept="application/pdf"
          disabled={busy}
          onChange={(e) => {
            let f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            let id = "";
            run(
              async () => {
                id = await db.upload(f);
              },
              "Résumé uploaded",
              () => {
                if (attach) patch({ resume: id });
              },
            );
          }}
        />
      </label>
    );
  }
  const fields = (
    key: keyof Job,
    name: string,
    placeholder = "",
    type = "text",
    required = false,
  ) => (
    <label>
      {name}
      <input
        type={type}
        value={String(job[key])}
        required={required}
        maxLength={key === "url" ? 2048 : 240}
        placeholder={placeholder}
        onChange={(e) => patch({ [key]: e.target.value })}
      />
    </label>
  );
  function taskRow(t: Task) {
    let j = s.jobs.find((j) => j.id === t.job)!;
    return (
      <div className={"entry " + (t.done ? "done" : "")} key={t.id}>
        <button
          aria-label={t.done ? "Reopen reminder" : "Complete reminder"}
          className="circle"
          disabled={j.archived || j.stage === "Closed"}
          onClick={() =>
            run(
              () => db.saveTask({ ...t, done: !t.done }),
              t.done ? "Reopened" : "Completed",
              () => {},
            )
          }
        >
          {t.done && <Check />}
        </button>
        <button className="grow" onClick={() => newTask(j, t)}>
          <strong>{t.title}</strong>
          <span>
            {j.company} · {relative(t.due)}, {time(t.due)}
          </span>
        </button>
        {!t.done && (
          <button
            aria-label={"Download calendar event for " + t.title}
            title="Download calendar event"
            onClick={() => saveCalendar([t])}
          >
            <CalendarDays />
          </button>
        )}
        <button
          aria-label="Delete reminder"
          onClick={() =>
            request(
              "Delete reminder",
              "Remove this follow-up permanently?",
              () => db.remove("reminders", t.id, t.version),
            )
          }
        >
          <Trash2 />
        </button>
      </div>
    );
  }
  function card(j: Job) {
    const reminder = next(j);
    return (
      <article
        key={j.id}
        className="card"
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData("text/plain", j.id);
          drag(j.id);
        }}
        onDragEnd={() => drag("")}
        onClick={() => details(j)}
      >
        <div className="row">
          <Brand name={j.company} />
          <div className="grow company">{j.company}</div>
          <button
            className="dots"
            aria-label={"Actions for " + j.company}
            onClick={(e) => {
              e.stopPropagation();
              edit(j);
              open("Job actions");
            }}
          >
            <Ellipsis />
          </button>
        </div>
        <button className="jobTitle">{j.title}</button>
        <div className="meta">
          <MapPin />
          {j.location || j.mode || "Location unspecified"}
        </div>
        <div className="chips">
          {j.mode && <span>{j.mode}</span>}
          {j.salary && <span>{j.salary}</span>}
        </div>
        <div className="cardBottom">
          {reminder ? (
            <span
              className={
                "due " + (Date.parse(reminder.due) <= clock ? "late" : "")
              }
              title={reminder.title}
            >
              <CalendarDays />
              {relative(reminder.due)}
            </span>
          ) : (
            <span>
              <Clock3 />
              {relative(j.updated)}
            </span>
          )}
          <div className="spacer" />
          {j.resume && <Paperclip />}
          {j.url && safeLink(j.url) && (
            <a
              aria-label="Open listing"
              onClick={(e) => e.stopPropagation()}
              href={j.url}
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLink />
            </a>
          )}
        </div>
      </article>
    );
  }
  const list = () => (
    <div className="list">
      {jobs.map((j) => (
        <div className="entry" key={j.id}>
          <Brand name={j.company} />
          <button className="grow" onClick={() => details(j)}>
            <strong>{j.title}</strong>
            <span>
              {[j.company, j.location || j.mode].filter(Boolean).join(" · ")}
              {latest(j) && (
                <small className="phoneMail">
                  {latest(j)?.kind} · {displayDate(latest(j)!.at)}
                </small>
              )}
            </span>
          </button>
          <span
            className={
              "optional mailType " + (needsAction(j) ? "attention" : "")
            }
          >
            {latest(j) ? (
              <>
                <Mail />
                {latest(j)?.kind}
              </>
            ) : (
              j.salary
            )}
          </span>
          <span className="optional mailDate">
            {latest(j) ? (
              thread(latest(j)!) ? (
                <a
                  href={thread(latest(j)!)}
                  className="link"
                  target="_blank"
                  rel="noreferrer"
                >
                  {displayDate(latest(j)!.at)} <ExternalLink />
                </a>
              ) : (
                displayDate(latest(j)!.at)
              )
            ) : j.applied ? (
              displayDate(j.applied)
            ) : (
              "—"
            )}
          </span>
          <span className={"status s" + stages.indexOf(j.stage)}>
            {j.stage}
          </span>
          <button
            aria-label="Job actions"
            onClick={() => {
              edit(j);
              open("Job actions");
            }}
          >
            <Ellipsis />
          </button>
        </div>
      ))}
    </div>
  );
  const notices = error && (
    <p className="error" role="alert">
      {error}
    </p>
  );
  const resetFilters = () => {
    search("");
    filter(defaultFilters);
  };
  const newButton =
    page === 0 ? (
      <button className="control" onClick={() => form()}>
        <Plus />
        Add job
      </button>
    ) : page === 1 ? (
      <button className="primary" onClick={() => newTask()}>
        <Plus />
        Add reminder
      </button>
    ) : page === 2 ? (
      fileChooser(false)
    ) : null;
  return (
    <>
      <header>
        <div className="frame top">
          <Logo />
          <nav>
            {[0, 6, 2, 4, 1, 3, 5].map((i) => {
              const p = pages[i];
              const Icon = icons[i];
              return (
                <button
                  key={p}
                  className={
                    (i === page ? "current " : "") +
                    ([1, 3, 5].includes(i) ? "compactHide" : "")
                  }
                  onClick={() => go(i)}
                >
                  <Icon />
                  {i === 0 ? (
                    <>
                      <span className="longLabel">{p}</span>
                      <span className="shortLabel">Tracker</span>
                    </>
                  ) : (
                    p
                  )}
                </button>
              );
            })}
            <button
              className={
                "moreNav " + ([1, 3, 5].includes(page) ? "current" : "")
              }
              onClick={() => open("More")}
            >
              <Ellipsis />
              More
            </button>
          </nav>
          <div className="spacer" />
          {db.demo && (
            <button className="preview" onClick={() => open("Settings")}>
              {db.hosted ? displayName : "On this device"}
            </button>
          )}
          <button
            className="alerts"
            aria-label="Notifications"
            onClick={() => open("Notifications")}
          >
            <Bell />
            {due.length > 0 && <i />}
          </button>
          <button
            aria-label="Profile and settings"
            title={displayName}
            className="avatar"
            onClick={() => open("Settings")}
          >
            {displayName
              .split(" ")
              .map((n) => n[0])
              .slice(0, 2)
              .join("")
              .toUpperCase()}
          </button>
        </div>
      </header>
      <main className="frame">
        <div className="pageTitle row">
          <div className="grow">
            <h1>{pages[page]}</h1>
            <p>
              {page === 0
                ? "Track your applications and follow up on inbox updates."
                : page === 1
                  ? "Manage follow-ups and deadlines in your local time."
                  : page === 2
                    ? "Compare your versions with a job description and find missing evidence."
                    : page === 3
                      ? "Compare requirements, compensation and next steps side by side."
                      : page === 4
                        ? "Rehearse for a role, review your answers and record interview rounds."
                        : page === 6
                          ? "Find engineering jobs across employer boards and job portals."
                          : "See your progress and find applications that may need a follow-up."}
            </p>
          </div>
          {newButton}
        </div>
        {!modal && notices}
        {db.hosted && legacy && !migration && !db.alreadyImported() && (
          <div className="legacy">
            <span>Earlier data on this device · {legacy}</span>
            <button className="control" onClick={() => open("Settings")}>
              Review import
            </button>
          </div>
        )}
        {page === 0 ? (
          <>
            {db.hosted ? (
              <div className="mailBar hosted">
                <div className="mailLogo">
                  <Mail />
                </div>
                <div className="grow">
                  <h2>
                    {offline
                      ? "Inbox refresh unavailable"
                      : cloud.paused
                        ? "Gmail updates paused"
                        : cloud.checked
                          ? "Gmail · " +
                            s.jobs.filter((j) => j.mail && !j.archived).length +
                            " tracked"
                          : checking
                            ? "Loading Gmail updates…"
                            : "Gmail inbox"}
                  </h2>
                  <p>
                    {offline
                      ? "Showing saved data. Refresh to retry."
                      : cloud.checked
                        ? "Last mailbox check " +
                          new Date(cloud.checked).toLocaleString(undefined, {
                            month: "short",
                            day: "numeric",
                            hour: "numeric",
                            minute: "2-digit",
                          }) +
                          " · " +
                          cloud.messages +
                          " messages"
                        : "Waiting for your first mailbox update."}
                  </p>
                </div>
                <button
                  className="control"
                  disabled={checking || busy}
                  onClick={() => open("Import from email")}
                >
                  <Upload />
                  Import
                </button>
                <button
                  title="Refresh all saved changes and Gmail results"
                  className="primary"
                  onClick={sync}
                  disabled={checking || busy}
                >
                  <RefreshCw />
                  {checking ? "Refreshing…" : "Refresh tracker"}
                </button>
              </div>
            ) : (
              <>
                {" "}
                <div className={"mailBar" + (!hasRealJobs ? " welcome" : "")}>
                  <div className="mailLogo">
                    <Mail />
                  </div>
                  <div className="grow">
                    <h2>
                      {hasRealJobs
                        ? s.jobs.filter((j) => j.mail).length +
                          " tracked from email"
                        : "Start with applications you’ve already sent"}
                    </h2>
                    <p>
                      {hasRealJobs
                        ? "Open an application to see its email history."
                        : s.gmailEnabled
                          ? "Scan Gmail, check matches and choose what to track."
                          : "Import your CareerOS inbox file or downloaded Gmail messages. Review matches before saving."}
                    </p>
                  </div>
                  <button
                    className="primary"
                    onClick={() => open("Import from email")}
                  >
                    <Upload />
                    Import from email
                  </button>
                </div>
              </>
            )}
            {!!s.jobs.length && (
              <div className="mailTabs">
                {[
                  ["All", s.jobs.filter((x) => !x.archived).length],
                  ["Requests", s.jobs.filter(needsAction).length],
                  [
                    "Viewed",
                    active.filter((j) => latest(j)?.kind === "Viewed").length,
                  ],
                  [
                    "Closed",
                    s.jobs.filter((x) => !x.archived && x.stage === "Closed")
                      .length,
                  ],
                  [
                    "Review",
                    s.jobs.filter((x) => !x.archived && review(x)).length,
                  ],
                ].map(([label, n]) => (
                  <button
                    key={label}
                    aria-pressed={tab === label}
                    onClick={() => {
                      show(String(label));
                      resetFilters();
                    }}
                  >
                    {label}
                    <b>{n}</b>
                  </button>
                ))}
              </div>
            )}
            {tab === "Requests" && (
              <p className="hint">
                These emails asked for a next step. Check each message for the
                deadline and whether you’ve already completed it.
              </p>
            )}
            {tab === "Review" && (
              <p className="hint">
                Check missing titles, similar receipts and submissions reported
                by an agent. Open the original emails before editing a record.
              </p>
            )}
            <div className="tools">
              <div className="search">
                <Search />
                <input
                  type="search"
                  placeholder="Search jobs or companies"
                  aria-label="Search jobs or companies"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              </div>
              <button
                className={"control " + (count ? "selected" : "")}
                onClick={() => open("Filters")}
              >
                <SlidersHorizontal />
                Filters{count > 0 ? " (" + count + ")" : ""}
              </button>
              <label className="control selectWrap">
                <ArrowDownWideNarrow />
                <select
                  aria-label="Sort by"
                  value={sort}
                  onChange={(e) => sortBy(e.target.value)}
                >
                  {[
                    "Last updated",
                    "Date added",
                    "Company",
                    "Next reminder",
                  ].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
                <ChevronDown />
              </label>
              <div className="spacer" />
              <label className="selectWrap tab">
                <select
                  aria-label="Application status"
                  value={tab}
                  onChange={(e) => {
                    show(e.target.value);
                    filter(defaultFilters);
                  }}
                >
                  {[
                    "All",
                    "Active",
                    "Requests",
                    "Viewed",
                    "Closed",
                    "Review",
                    "Archived",
                  ].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
                <ChevronDown />
              </label>
              <div className="toggle">
                {[Columns3, List].map((Ic, i) => (
                  <button
                    key={i}
                    aria-label={i ? "List view" : "Board view"}
                    aria-pressed={
                      i
                        ? layout === "list" || tab !== "Active"
                        : layout === "board" && tab === "Active"
                    }
                    onClick={() => {
                      switchLayout(i ? "list" : "board");
                      if (!i) show("Active");
                    }}
                  >
                    <Ic />
                  </button>
                ))}
              </div>
            </div>
            {!hasRealJobs && tab === "All" ? null : !jobs.length ? (
              <div className="empty">
                <Inbox />
                <h2>
                  {query || count
                    ? "No matching jobs"
                    : tab === "Active"
                      ? "Save your first job"
                      : "No " + tab.toLowerCase() + " jobs"}
                </h2>
                <p>
                  {query || count
                    ? "Try a different search or clear your filters."
                    : "Add a role and set a reminder to keep your search moving."}
                </p>
                {query || count ? (
                  <button className="control" onClick={resetFilters}>
                    Clear filters
                  </button>
                ) : (
                  <button className="control" onClick={() => form()}>
                    Add job
                  </button>
                )}
              </div>
            ) : layout === "list" || tab !== "Active" ? (
              list()
            ) : (
              <div className={"board " + (drop ? "dragging" : "")}>
                {stages.slice(0, 4).map((stage, i) => {
                  const rows = jobs.filter((j) => j.stage === stage);
                  const Ic = stepIcons[i];
                  return (
                    <section
                      key={stage}
                      className={"column s" + i}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        let j = jobs.find((x) => x.id === drop);
                        drag("");
                        if (j) move(j, stage);
                      }}
                    >
                      <div className="row coltitle">
                        <span className="stageIcon">
                          <Ic />
                        </span>
                        <b>{stage}</b>
                        <span className="number">{rows.length}</span>
                        <div className="spacer" />
                        <button
                          aria-label={"Add to " + stage}
                          onClick={() =>
                            form({
                              ...blank(),
                              stage,
                              applied: i ? today() : "",
                            })
                          }
                        >
                          <Plus />
                        </button>
                      </div>
                      {rows.map(card)}
                      <button
                        className="addHere"
                        onClick={() =>
                          form({ ...blank(), stage, applied: i ? today() : "" })
                        }
                      >
                        <Plus />
                        Add job
                      </button>
                    </section>
                  );
                })}
              </div>
            )}
          </>
        ) : page === 1 ? (
          <>
            <ReminderTools tasks={tasks} alerts={alerts} />
            <div className="list">
              {tasks.length ? (
                tasks.map(taskRow)
              ) : (
                <div className="empty">
                  <CalendarClock />
                  <h2>No reminders yet</h2>
                  <p>Set a follow-up for a saved or active job.</p>
                </div>
              )}
            </div>
          </>
        ) : page === 6 ? (
          <Discover
            query={prefs}
            change={setPrefs}
            applied={s.jobs}
            busy={busy}
            offline={mode === "Offline"}
            compare={(p, cv) => {
              go(2);
              chooseListing({ ...p, cv });
            }}
            save={(p) => {
              const { company, title, url, description, location, mode } = p;
              run(
                () =>
                  db.saveJob({
                    ...blank(),
                    company,
                    title,
                    url,
                    description,
                    location,
                    mode,
                  }),
                "Saved to applications",
              );
            }}
          />
        ) : page === 3 ? (
          <Compare jobs={s.jobs.filter((j) => !j.archived)} details={details} />
        ) : page === 4 ? (
          <Practice
            jobs={s.jobs.filter((j) => !j.archived)}
            initial={practiceId}
            busy={busy}
            save={(j) => run(() => db.saveJob(j), "Answers saved")}
          />
        ) : page === 5 ? (
          <Summary state={s} details={details} follow={newTask} />
        ) : (
          <>
            {" "}
            <Match
              state={s}
              mode={mode}
              change={changeMode}
              posting={listing}
              forget={() => chooseListing(undefined)}
              shared={!!profile?.community}
            />
            <h2 className="libraryTitle">Saved PDFs</h2>
            <div className="list">
              {s.docs.length ? (
                s.docs.map((d) => (
                  <div className="entry" key={d.id}>
                    <FileText />
                    <div className="grow">
                      <strong>{d.name}</strong>
                      <span>
                        {Math.ceil(d.size / 1024)} KB · {displayDate(d.created)}{" "}
                        · {s.jobs.filter((j) => j.resume === d.id).length}{" "}
                        attached
                      </span>
                    </div>
                    <button
                      aria-label="Download PDF"
                      onClick={() =>
                        run(() => db.getFile(d.id, d.name), "Downloaded")
                      }
                    >
                      <Download />
                    </button>
                    <button
                      aria-label="Delete PDF"
                      onClick={() =>
                        request(
                          "Delete résumé",
                          "Only unattached files may be removed.",
                          () => db.remove("files", d.id),
                        )
                      }
                    >
                      <Trash2 />
                    </button>
                  </div>
                ))
              ) : (
                <div className="empty">
                  <FileText />
                  <h2>No résumés yet</h2>
                  <p>
                    Upload a PDF up to 3 MB. Each upload creates a new version.
                  </p>
                </div>
              )}
            </div>
          </>
        )}
      </main>
      {modal && (
        <Modal
          title={modal === "Settings" ? "Profile & settings" : modal}
          close={close}
        >
          {modal === "Import from email" && (
            <ImportPanel
              s={s}
              busy={busy}
              save={(items) =>
                run(
                  () => db.saveBatch(items),
                  items.length + " entries imported",
                  () => {
                    open("");
                    nav(0);
                    show("All");
                    switchLayout("list");
                    resetFilters();
                  },
                )
              }
            />
          )}
          {["Add job", "Edit job"].includes(modal) && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!job.company.trim() || !job.title.trim())
                  return err("Enter a company and a job title.");
                if (job.url && !safeLink(job.url))
                  return err("Use an http or https listing URL.");
                run(
                  () =>
                    db.saveJob({
                      ...job,
                      title: job.title.trim(),
                      company: job.company.trim(),
                    }),
                  "Job saved",
                  () => {
                    go(0);
                    show(
                      job.archived
                        ? "Archived"
                        : job.stage === "Closed"
                          ? "Closed"
                          : "Active",
                    );
                  },
                );
              }}
            >
              <div className="fields">
                {fields("company", "Company", "Company name", "text", true)}
                {fields("title", "Job title", "Role title", "text", true)}
              </div>
              {fields("url", "Job link", "https://…", "url")}
              <div className="fields">
                <label>
                  Stage
                  <select
                    value={job.stage}
                    onChange={(e) =>
                      patch({
                        stage: e.target.value as Stage,
                        applied:
                          job.applied ||
                          (job.mail
                            ? ""
                            : e.target.value === "Saved"
                              ? ""
                              : today()),
                      })
                    }
                  >
                    {stages.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                {fields("applied", "Applied date", "", "date")}
                {fields("location", "Location", "City or region")}
                <label>
                  Work mode
                  <select
                    value={job.mode}
                    onChange={(e) => patch({ mode: e.target.value })}
                  >
                    {["", "On-site", "Hybrid", "Remote"].map((x) => (
                      <option value={x} key={x}>
                        {x || "Unspecified"}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {fields(
                "salary",
                "Salary range",
                "e.g. £60,000 – £75,000 / year",
              )}
              <label>
                Notes
                <textarea
                  value={job.notes}
                  maxLength={5000}
                  onChange={(e) => patch({ notes: e.target.value })}
                />
              </label>
              <button
                type="button"
                className="link"
                onClick={() => expand(!expanded)}
              >
                {expanded ? "Hide" : "Show"} job description <ChevronDown />
              </button>
              {expanded && (
                <textarea
                  aria-label="Job description"
                  maxLength={40000}
                  value={job.description}
                  onChange={(e) => patch({ description: e.target.value })}
                />
              )}
              {job.stage === "Closed" && next(job) && (
                <p>Closing this role completes its open reminders.</p>
              )}
              <div className="actions">
                <button type="button" onClick={close}>
                  Cancel
                </button>
                <button disabled={busy} className="primary">
                  Save job
                </button>
              </div>
            </form>
          )}
          {modal === "Job actions" && (
            <div className="stack">
              <h3>
                {job.company} · {job.title}
              </h3>
              <button onClick={() => details(job)}>
                <BriefcaseBusiness />
                View details
              </button>
              <button onClick={() => form(job)}>
                <PenLine />
                Edit job
              </button>
              {!job.archived && job.stage !== "Closed" && (
                <button onClick={() => newTask(job)}>
                  <Bell />
                  Set reminder
                </button>
              )}
              <button
                onClick={() =>
                  job.archived
                    ? run(
                        () => db.saveJob({ ...job, archived: false }),
                        "Restored",
                      )
                    : request(
                        "Archive job",
                        "Archiving completes open reminders. You can restore this job from Archived.",
                        () => db.saveJob({ ...job, archived: true }),
                      )
                }
              >
                <Archive />
                {job.archived ? "Restore" : "Archive"}
              </button>
              <button
                className="danger"
                onClick={() =>
                  request(
                    "Delete job",
                    "The job, submission record, reminders and history will be permanently removed. Original PDFs stay in Résumés.",
                    () => db.remove("jobs", job.id, job.version),
                  )
                }
              >
                <Trash2 />
                Delete job
              </button>
            </div>
          )}
          {modal === "Job details" && (
            <>
              <div className="row">
                <Brand name={job.company} />
                <div className="grow">
                  <h2>{job.title}</h2>
                  <p>{job.company}</p>
                </div>
                <button
                  aria-label="Job actions"
                  onClick={() => open("Job actions")}
                >
                  <Ellipsis />
                </button>
              </div>
              <p>
                {[job.location, job.mode, job.salary]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {job.url && safeLink(job.url) && (
                <a
                  href={job.url}
                  className="link"
                  rel="noreferrer"
                  target="_blank"
                >
                  Open listing <ExternalLink />
                </a>
              )}
              <label>
                Stage
                <select
                  value={job.stage}
                  disabled={busy}
                  onChange={(e) => move(job, e.target.value as Stage)}
                >
                  {stages.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              {job.applied && <p>Applied {job.applied}</p>}
              <button
                className="link"
                onClick={() => {
                  go(4);
                  practiceRole(job.id);
                }}
              >
                <MessageCircleQuestion />
                Practice for this role
              </button>
              <Timeline job={job} />
              {job.suggested && !latest(job)?.handled && (
                <div className="stack">
                  <p>
                    Recent email suggests a change to {job.suggested}. Review it
                    before changing the stage.
                  </p>
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() =>
                      move({ ...job, suggested: undefined }, job.suggested!)
                    }
                  >
                    Move to {job.suggested}
                  </button>
                </div>
              )}
              {job.uncertain && !latest(job)?.handled && (
                <p>
                  Check whether this is a separate application or an update to
                  another role.
                </p>
              )}
              {job.mail &&
                (needsAction(job) || review(job) || latest(job)?.handled) && (
                  <button
                    className="control"
                    disabled={busy}
                    onClick={() => {
                      const events = evidence(job);
                      events[0].handled = !events[0].handled;
                      run(
                        () =>
                          db.saveJob({ ...job, mail: JSON.stringify(events) }),
                        events[0].handled
                          ? "Marked reviewed"
                          : "Review reopened",
                      );
                    }}
                  >
                    <CheckCircle2 />
                    {latest(job)?.handled
                      ? "Undo review"
                      : "Mark email reviewed"}
                  </button>
                )}
              <p className="note">{job.notes}</p>
              {job.description && (
                <details>
                  <summary>Job description</summary>
                  <p className="note">{job.description}</p>
                </details>
              )}
              <button
                className="control"
                onClick={() => {
                  go(2);
                  chooseListing({
                    title: job.title,
                    description: job.description,
                    location: job.location,
                    company: job.company,
                    url: job.url,
                    posted: "",
                    mode: job.mode,
                    experience: "",
                    source: "Tracker",
                  });
                }}
              >
                <Scale /> Compare résumé with this role
              </button>
              <div className="sectionTitle">
                <b>Submitted résumé</b>
              </div>
              {job.resume ? (
                <button
                  className="link"
                  onClick={() =>
                    run(
                      () =>
                        db.getFile(
                          job.resume,
                          s.docs.find((d) => d.id === job.resume)!.name,
                        ),
                      "Downloaded",
                      () => {},
                    )
                  }
                >
                  <Download />
                  {s.docs.find((d) => d.id === job.resume)?.name}
                </button>
              ) : (
                <button
                  className="control"
                  onClick={() => open("Record submission")}
                >
                  <Paperclip />
                  Attach résumé
                </button>
              )}
              <div className="sectionTitle">
                <b>Reminders</b>
                {!job.archived && job.stage !== "Closed" && (
                  <button className="link" onClick={() => newTask(job)}>
                    <Plus />
                    Add reminder
                  </button>
                )}
              </div>
              {tasks.filter((t) => t.job === job.id).map(taskRow)}
              {!next(job) && <p>No upcoming reminders</p>}
              <div className="sectionTitle">
                <b>Tracker history</b>
              </div>
              {s.history
                .filter((h) => h.job === job.id)
                .sort((a, b) => b.at.localeCompare(a.at))
                .map((h, i) => (
                  <div className="row history" key={i}>
                    <span>{h.stage}</span>
                    <div className="spacer" />
                    {new Date(h.at).toLocaleString()}
                  </div>
                ))}
              <div className="actions">
                <button className="control" onClick={() => form(job)}>
                  <PenLine />
                  Edit job
                </button>
              </div>
            </>
          )}
          {modal === "Record submission" && (
            <>
              <p>
                Choose the exact PDF you sent to {job.company}. This permanently
                locks that version to this application. Nothing is sent
                externally.
              </p>
              <label>
                Résumé
                <select
                  value={job.resume}
                  onChange={(e) => patch({ resume: e.target.value })}
                >
                  <option value="">Choose a PDF</option>
                  {s.docs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} · {displayDate(d.created)}
                    </option>
                  ))}
                </select>
              </label>
              {fileChooser(true)}
              {fields("applied", "Applied date", "", "date")}
              <div className="actions">
                <button
                  className="primary"
                  disabled={!job.resume || busy}
                  onClick={() =>
                    run(
                      () =>
                        db.saveJob({
                          ...job,
                          stage: job.stage === "Saved" ? "Applied" : job.stage,
                        }),
                      "Submission recorded",
                    )
                  }
                >
                  Record submission
                </button>
              </div>
            </>
          )}
          {modal === "Filters" && (
            <>
              <label>
                Work mode
                <select
                  value={filters.mode}
                  onChange={(e) => filter({ ...filters, mode: e.target.value })}
                >
                  <option value="">Any work mode</option>
                  {["Remote", "Hybrid", "On-site"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                Company
                <select
                  value={filters.company}
                  onChange={(e) =>
                    filter({ ...filters, company: e.target.value })
                  }
                >
                  <option value="">All companies</option>
                  {Array.from(new Set(s.jobs.map((j) => j.company)))
                    .sort()
                    .map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                </select>
              </label>
              <label className="row check">
                <input
                  type="checkbox"
                  checked={filters.hasTask}
                  onChange={(e) =>
                    filter({ ...filters, hasTask: e.target.checked })
                  }
                />
                Has open reminders
              </label>
              <div className="actions">
                <button onClick={() => filter(defaultFilters)}>Reset</button>
                <button className="primary" onClick={close}>
                  Show {jobs.length} jobs
                </button>
              </div>
            </>
          )}
          {["Add reminder", "Edit reminder"].includes(modal) &&
            (active.length && task ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  let f = new FormData(e.currentTarget);
                  let title = String(f.get("title")).trim();
                  if (!title) return err("Enter a reminder.");
                  run(
                    () =>
                      db.saveTask({
                        ...task,
                        job: String(f.get("job")),
                        title,
                        due: new Date(String(f.get("due"))).toISOString(),
                        done: false,
                      }),
                    "Reminder saved",
                  );
                }}
              >
                <label>
                  Job
                  <select
                    key={task.job}
                    name="job"
                    required
                    defaultValue={task.job}
                  >
                    {active.map((j) => (
                      <option value={j.id} key={j.id}>
                        {j.company} · {j.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Reminder
                  <input
                    required
                    name="title"
                    maxLength={240}
                    defaultValue={task.title}
                    placeholder="Follow up with recruiter"
                  />
                </label>
                <label>
                  Date and time
                  <input
                    required
                    type="datetime-local"
                    name="due"
                    defaultValue={localDate(new Date(task.due))}
                  />
                </label>
                <p>
                  {Intl.DateTimeFormat().resolvedOptions().timeZone} ·{" "}
                  {s.emailEnabled ? "In-app and email" : "In-app notification"}
                </p>
                <div className="actions">
                  <button className="primary" disabled={busy}>
                    Save reminder
                  </button>
                </div>
              </form>
            ) : (
              <>
                <p>Save an active job to schedule a follow-up.</p>
                <button className="primary" onClick={() => form()}>
                  Add job
                </button>
              </>
            ))}
          {modal === "More" && (
            <div className="stack">
              {[1, 3, 5].map((i) => (
                <button className="control" key={i} onClick={() => go(i)}>
                  {pages[i]}
                </button>
              ))}
              <button className="control" onClick={() => open("Settings")}>
                Profile &amp; settings
              </button>
            </div>
          )}
          {modal === "Settings" && (
            <div className="stack">
              <div className="identity">
                <div className="eyebrow">
                  {db.hosted ? "Private account" : "Account"}
                </div>
                <h2>{displayName}</h2>
                {profile ? (
                  <>
                    <p>{profile.email}</p>
                    <strong>
                      Gmail ·{" "}
                      {cloud.paused
                        ? "Paused"
                        : cloud.checked
                          ? "Connected"
                          : "Awaiting sync"}
                    </strong>
                  </>
                ) : db.hosted ? (
                  <p>Account details unavailable. Refresh to retry.</p>
                ) : null}
              </div>
              <h3>Review mode</h3>
              <Modes mode={mode} change={changeMode} />
              <p>
                This setting applies to résumé analysis and discovery on this
                device. The private tracker still syncs separately.
              </p>
              {!db.demo && s.gmailEnabled && (
                <section className="stack">
                  <h3>Gmail access</h3>
                  <p>
                    Optional read-only access covers your mailbox. Only scan
                    when you choose. Use the same Google account you used to
                    sign in. Disconnecting removes this session’s access. You
                    can also revoke access in Google Account settings.
                  </p>
                  {s.gmailConnected ? (
                    <button
                      className="control"
                      disabled={busy}
                      onClick={() =>
                        run(db.disconnectGmail, "Gmail disconnected")
                      }
                    >
                      Disconnect Gmail
                    </button>
                  ) : (
                    <button
                      className="control"
                      disabled={busy}
                      onClick={() => run(db.connectGmail, "Opening Google")}
                    >
                      Connect Gmail
                    </button>
                  )}
                </section>
              )}
              {!db.demo && s.emailAvailable && (
                <button
                  className="control"
                  disabled={busy}
                  onClick={() =>
                    run(
                      () => db.reminderEmail(!s.emailEnabled),
                      "Email preference saved",
                    )
                  }
                >
                  {s.emailEnabled
                    ? "Disable email reminders"
                    : "Email me about upcoming reminders"}
                </button>
              )}
              {db.hosted ? (
                <>
                  <p>CareerOS v0.9 · Signed in with ChatGPT</p>
                  <p>
                    Jobs, reminders, practice answers and PDFs sync across your
                    devices. Refresh to see the latest changes. Reminders appear
                    while the tracker is open.
                  </p>
                  {legacy && (
                    <div className="stack">
                      <h3>Earlier browser data</h3>
                      <p>
                        {legacy}. Import only your own data. Matching cloud
                        edits take priority. The original stays in this browser.
                      </p>
                      <button
                        className="control"
                        disabled={busy}
                        onClick={() =>
                          run(
                            db.downloadLegacy,
                            "Browser backup downloaded",
                            () => {},
                          )
                        }
                      >
                        Download browser backup
                      </button>
                      <button
                        className="primary"
                        disabled={busy || checking}
                        onClick={() =>
                          run(
                            async () => {
                              const conflicts = await db.importLegacy();
                              try {
                                localStorage.setItem(
                                  "careeros-v04-imported",
                                  "yes",
                                );
                              } catch {}
                              showMigration(
                                conflicts
                                  ? conflicts +
                                      " overlapping edits left in this browser. Cloud edits preserved."
                                  : "Import complete. Your original is still available here.",
                              );
                            },
                            "Browser records reviewed",
                            () => {},
                          )
                        }
                      >
                        Import into my account
                      </button>
                      <p role="status">{migration}</p>
                    </div>
                  )}
                  <a href="/signout-with-chatgpt?return_to=%2F" target="_top">
                    Sign out
                  </a>
                </>
              ) : db.demo ? (
                <p>
                  Your tracker is stored in this browser. Reminders appear while
                  the tracker is open. Clearing browser data removes your edits.{" "}
                  {db.personal &&
                    "Your downloaded file still contains the original import."}
                </p>
              ) : (
                <p>Your private workspace</p>
              )}
              {db.hosted && (
                <>
                  <h3>Gmail updates</h3>
                  <p>
                    Gmail checks run at 9 am and 6 pm IST. Refresh loads the
                    latest saved results. Pausing stops future imports. No
                    messages are changed in Gmail.
                  </p>
                  <button
                    className="control"
                    disabled={busy || checking}
                    onClick={() =>
                      run(async () => {
                        await db.syncSettings(
                          cloud.paused ? "resume" : "pause",
                        );
                        await sync();
                      }, "Sync preferences updated")
                    }
                  >
                    {cloud.paused ? "Resume updates" : "Pause updates"}
                  </button>
                  <button
                    className="danger"
                    onClick={() =>
                      request(
                        "Erase synced data",
                        "Pause imports and delete all synced jobs, reminders, answers, PDFs and inbox records across devices. Earlier browser copies and exports remain. Your Gmail messages will not change.",
                        async () => {
                          await db.syncSettings("erase");
                          report({ paused: 1 });
                        },
                      )
                    }
                  >
                    Erase synced data
                  </button>
                </>
              )}
              <button
                disabled={busy}
                onClick={() => run(() => db.exportAll(s), "Export downloaded")}
              >
                <Download />
                Export data and PDFs
              </button>
              {!db.demo && (
                <button onClick={() => run(db.logout, "Signed out")}>
                  <LogOut />
                  Sign out
                </button>
              )}
              <button
                className="danger"
                onClick={() =>
                  request(
                    db.hosted
                      ? "Clear cloud workspace"
                      : db.demo
                        ? "Clear workspace"
                        : "Delete account",
                    db.hosted
                      ? "Delete all jobs, answers, PDFs and reminders across devices. Gmail records can return on refresh. Earlier browser copies remain."
                      : db.demo
                        ? "Remove all jobs and files in this browser. Synced entries can return at the next refresh."
                        : "Delete all CareerOS data including your files. This cannot be undone. Your login provider account stays active.",
                    () => db.reset(),
                  )
                }
              >
                <Trash2 />
                {db.hosted
                  ? "Clear cloud workspace"
                  : db.demo
                    ? "Clear local data"
                    : "Delete account"}
              </button>
            </div>
          )}
          {modal === "Confirm" && confirm && (
            <>
              <p>{confirm.note}</p>
              <div className="actions">
                <button onClick={close}>Cancel</button>
                <button
                  disabled={busy}
                  className="primary"
                  onClick={() => run(confirm.act, "Done", () => go(page))}
                >
                  {confirm.title}
                </button>
              </div>
            </>
          )}
          {modal === "Notifications" && (
            <>
              {due.length ? due.map(taskRow) : <p>You’re all caught up.</p>}
              <button className="link" onClick={() => go(1)}>
                All reminders
              </button>
            </>
          )}
          {notices}
        </Modal>
      )}
      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 />
          {toast}
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
