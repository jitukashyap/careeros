// The browser injects this function only when the user opens the popup.
function capture() {
  const url = new URL(location.href);
  if (url.protocol !== "https:" || url.username || url.password) return null;
  url.hash = "";
  for (const key of [...url.searchParams.keys()])
    if (!["gh_jid", "jobId", "jk", "currentJobId"].includes(key))
      url.searchParams.delete(key);
  let job;
  for (const script of [
    ...document.querySelectorAll('script[type="application/ld+json"]'),
  ].slice(0, 20)) {
    if (script.textContent.length > 500000) continue;
    try {
      const data = JSON.parse(script.textContent);
      job = [data]
        .flat()
        .flatMap((x) => x?.["@graph"] ?? [x])
        .find((x) => [x?.["@type"]].flat().includes("JobPosting"));
      if (job) break;
    } catch {}
  }
  const address = [job?.jobLocation].flat()[0]?.address;
  const selected = getSelection()?.toString().trim();
  const description =
    selected ||
    String(job?.description || "")
      .replace(/<\/(?:p|li|div)>|<br\s*\/?>/gi, "\n")
      .replace(/<[^>]*>/g, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&nbsp;/gi, " ")
      .trim();
  return {
    url: url.href,
    title: String(
      job?.title || document.querySelector("h1")?.innerText || document.title,
    ).slice(0, 240),
    company: String(job?.hiringOrganization?.name || "").slice(0, 240),
    location: [
      address?.addressLocality,
      address?.addressRegion,
      address?.addressCountry?.name || address?.addressCountry,
    ]
      .filter(Boolean)
      .join(", ")
      .slice(0, 240),
    description: description.slice(0, 40000),
  };
}
const form = document.querySelector("form"),
  statusLine = document.querySelector("#status");
async function readTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: capture,
  });
  if (!result) throw Error();
  for (const [key, value] of Object.entries(result))
    form.elements.namedItem(key).value = value;
  statusLine.textContent =
    "Review the public link and remove personal details. Select text on the page before clipping to use it as the description.";
  form.querySelector("button").disabled = false;
}
readTab().catch(
  () =>
    (statusLine.textContent = "Open a public HTTPS job posting and try again."),
);
form.onsubmit = (e) => {
  e.preventDefault();
  const blob = new Blob(
    [
      JSON.stringify({
        format: "careeros-job-v1",
        ...Object.fromEntries(new FormData(form)),
      }),
    ],
    { type: "application/json" },
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "careeros-job.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  statusLine.textContent =
    "Open Discover in CareerOS and choose Import job file.";
};
