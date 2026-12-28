import {
  LayoutGrid,
  Compass,
  Bell,
  FileText,
  Scale,
  MessagesSquare,
  ChartNoAxesColumn,
  Ellipsis,
  Settings2,
  Bookmark,
  Send,
  Trophy,
  CalendarClock,
  Sparkles,
} from "lucide-react";
import { Logo } from "./Brand";
import { stages } from "./model";
import type { Mode } from "./Modes";
export const pages = [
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
  CalendarClock,
  FileText,
  Scale,
  MessagesSquare,
  ChartNoAxesColumn,
  Compass,
];
const groups = [
  { title: "Workspace", items: [0, 6, 1, 5] },
  { title: "Preparation", items: [2, 3, 4] },
];
export const morePages = [1, 5, 4];
export function Shell({
  page,
  go,
  open,
  name,
  mode,
  due,
}: {
  page: number;
  go: (n: number) => void;
  open: (s: string) => void;
  name: string;
  mode: Mode;
  due: number;
}) {
  const link = (i: number) => {
    const Icon = icons[i];
    return (
      <button
        key={i}
        aria-current={i === page ? "page" : undefined}
        onClick={() => i !== page && go(i)}
      >
        <Icon aria-hidden />
        {i === 0 ? (
          <>
            <span className="desktopName">Applications</span>
            <span className="mobileName">Tracker</span>
          </>
        ) : (
          pages[i]
        )}
        {i === 1 && due > 0 && (
          <span className="dueCount" aria-label={due + " due"}>
            {due}
          </span>
        )}
      </button>
    );
  };
  return (
    <header className="shell">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Logo />
      <nav className="sideMenu" aria-label="CareerOS">
        {groups.map((g) => (
          <div key={g.title} className="navGroup">
            <div className="groupTitle">{g.title}</div>
            {g.items.map(link)}
          </div>
        ))}
      </nav>
      <nav className="dock" aria-label="CareerOS">
        {[0, 6, 2, 3].map(link)}
        <button
          aria-haspopup="dialog"
          className={morePages.includes(page) ? "onMore" : ""}
          onClick={() => open("More")}
        >
          <Ellipsis aria-hidden />
          More
        </button>
      </nav>
      <div className="sideSpace" aria-hidden="true">
        <svg viewBox="0 0 240 132" preserveAspectRatio="none">
          {Array.from({ length: 14 }, (_, i) => (
            <path
              key={i}
              d={
                "M-20 " +
                (92 + i * 4) +
                " C64 " +
                (108 - i * 5) +
                " 122 " +
                (95 + i * 7) +
                " 265 " +
                (6 + i * 5)
              }
            />
          ))}
        </svg>
      </div>
      <button className="modeLink" onClick={() => open("Settings")}>
        <Sparkles aria-hidden />
        Review mode <b>{mode}</b>
      </button>
      <button
        className="notify"
        onClick={() => open("Notifications")}
        aria-label={"Notifications, " + due + " due"}
      >
        <Bell aria-hidden />
        <span>Notifications</span>
        {due > 0 && <i />}
      </button>
      <button
        className="account"
        title={name}
        aria-label={"Profile and settings for " + name}
        onClick={() => open("Settings")}
      >
        <span className="portrait" aria-hidden>
          {name
            .split(/\s+/)
            .map((x) => x[0])
            .slice(0, 2)
            .join("")
            .toUpperCase() || "ME"}
        </span>
        <span className="person">
          <strong>{name}</strong>
          <small>Profile &amp; settings</small>
        </span>
        <Settings2 aria-hidden />
      </button>
    </header>
  );
}
export function StageSummary({
  counts,
  selected,
  choose,
}: {
  counts: Record<string, number>;
  selected: string;
  choose: (s: string) => void;
}) {
  const labels = ["Saved", "Applied", "Interviews", "Offers"];
  const total = stages.slice(0, 4).reduce((sum, s) => sum + counts[s], 0);
  return (
    <section
      aria-label="Current stages of active jobs"
      className="summaryStrip"
    >
      {[Bookmark, Send, MessagesSquare, Trophy].map((Icon, i) => {
        const stage = stages[i],
          n = counts[stage];
        return (
          <button
            key={stage}
            className={"stat s" + i}
            onClick={() => choose(stage === selected ? "" : stage)}
            title={n + " of " + total + " active jobs"}
            aria-pressed={stage === selected}
            aria-label={
              labels[i] +
              ", " +
              n +
              " of " +
              total +
              " active jobs. Filter by this stage"
            }
          >
            <span className="metricIcon">
              <Icon aria-hidden />
            </span>
            <span className="statData">
              <span>{labels[i]}</span>
              <strong>{n.toLocaleString()}</strong>
            </span>
            <svg className="ring" aria-hidden viewBox="0 0 44 44">
              <circle cx="22" cy="22" r="18" />
              <circle
                cx="22"
                cy="22"
                r="18"
                pathLength="100"
                strokeDasharray={(total ? (100 * n) / total : 0) + " 100"}
              />
            </svg>
          </button>
        );
      })}
    </section>
  );
}
