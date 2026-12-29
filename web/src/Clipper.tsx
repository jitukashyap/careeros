import { useState } from "react";
import { parseClip } from "./clip";
import type { Job } from "./model";
export function Clipper({
  review,
  applied,
}: {
  review: (clip: ReturnType<typeof parseClip>) => void;
  applied: Job[];
}) {
  const [note, tell] = useState("");
  return (
    <div className="clipbar">
      <label className="fileDrop">
        Import job file
        <input
          type="file"
          accept=".json"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            try {
              if (f.size > 160000) throw Error();
              const clip = parseClip(await f.text());
              if (applied.some((j) => j.url === clip.url))
                return tell("This link is already in Applications.");
              tell("");
              review(clip);
            } catch {
              tell(
                "Choose a CareerOS job JSON file with a company, title and public HTTPS link.",
              );
            }
          }}
        />
      </label>
      <details>
        <summary>Get the browser extension</summary>
        <p>
          <a className="plainLink" href="/careeros-clipper.zip" download>
            Download the Chrome or Edge clipper
          </a>
          . Unzip it. On the browser’s Extensions page, turn on Developer mode,
          select Load unpacked and choose the folder.
        </p>
        <p>
          On a public job page, select the description and click the extension.
          Check the fields, download the job file and import it here. You can
          edit the draft before saving. The extension sends nothing to CareerOS.
        </p>
      </details>
      <span role="status">{note}</span>
    </div>
  );
}
