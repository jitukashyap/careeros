import { fit, type Fit } from "./fit.ts";
import { summaryFor } from "./plan.ts";
export const letters = "ABCDE";
export function assess(descriptions: string[], cv: string) {
  const reports = descriptions.map((text) => fit(cv, text));
  const skills = [
    ...new Set(reports.flatMap((r) => r.rows.map((x) => x.term))),
  ].map((term) => {
    const cells = reports.map((r) => r.rows.find((x) => x.term === term));
    return {
      term,
      cells,
      common: cells.every(Boolean),
      different: cells.some((x) => x?.level !== cells[0]?.level),
    };
  });
  const scored = reports.filter((r) => r.score !== null);
  const best =
    cv.trim() && scored.length === reports.length && reports.length > 1
      ? Math.max(...scored.map((r) => r.score!))
      : null;
  const winners =
    best === null
      ? []
      : reports.flatMap((r, i) => (r.score === best ? [letters[i]] : []));
  const overview = reports
    .map(
      (r, i) =>
        "Role " +
        letters[i] +
        " · " +
        (r.score === null
          ? "Unscored, insufficient requirements"
          : summaryFor(r).slice(0, 1700)),
    )
    .join("\n\n");
  return { reports, skills, winners, overview };
}
export function versionRows(reports: Fit[]) {
  return reports[0].rows.map((row) => {
    const cells = reports.map((r) => r.rows.find((x) => x.term === row.term)!);
    return {
      row,
      cells,
      different: cells.some((x) => x.quality !== row.quality),
    };
  });
}
export const evidenceLabel = (q: number) =>
  q === 1 ? "Example" : q ? "Mention" : "No evidence";
