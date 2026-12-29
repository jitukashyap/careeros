import { useState } from "react";
import { versionRows, evidenceLabel } from "./comparison";
import type { Fit } from "./fit";
export function Versions({
  reports,
}: {
  reports: { name: string; result: Fit }[];
}) {
  const [only, toggle] = useState(true);
  const rows = versionRows(reports.map((v) => v.result)),
    changes = rows.filter((x) => x.different);
  const lead = reports[0].result.score!,
    next = reports[1].result.score!;
  return (
    <div className="versions">
      <h3>
        {lead === next
          ? "Top versions tied at " + lead + "%"
          : reports[0].name +
            " leads by " +
            (lead - next) +
            " percentage points"}
      </h3>
      <p>
        {changes.length
          ? changes.length +
            " of " +
            rows.length +
            " skills have different evidence. Expand a cell to check its exact wording."
          : "Every version shows the same evidence levels. Check the wording before choosing."}
      </p>
      {changes.length > 0 && (
        <button
          className="control"
          aria-pressed={only}
          onClick={() => toggle(!only)}
        >
          Differences only
        </button>
      )}
      <div
        className="scrollGrid"
        tabIndex={0}
        role="region"
        aria-label="Resume version comparison"
      >
        <table>
          <thead>
            <tr>
              <th>Requirement</th>
              {reports.map((v, i) => (
                <th key={i}>
                  {i + 1}. {v.name}
                  <small>{v.result.score}%</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(only && changes.length ? changes : rows).map(({ row, cells }) => (
              <tr key={row.term}>
                <th scope="row">
                  <details>
                    <summary>{row.term}</summary>
                    {row.need}
                  </details>
                  <small>{row.level}</small>
                </th>
                {cells.map((x, i) => (
                  <td key={i}>
                    {x.line ? (
                      <details>
                        <summary
                          className={x.quality === 1 ? "good" : "partial"}
                        >
                          {evidenceLabel(x.quality)}
                        </summary>
                        {x.line}
                      </details>
                    ) : (
                      <span className="missing">No evidence</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>Choose a version for the full report</h3>
    </div>
  );
}
