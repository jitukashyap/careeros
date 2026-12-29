# CareerOS integrations

The GitHub repository contains portable source. Keep a live personal workspace private. Never commit an export, a runtime secret, a job snapshot or a hosting manifest.

## Collect postings

Discover checks 16 fixed employer boards on [Ashby](https://developers.ashbyhq.com/docs/public-job-posting-api), [Lever](https://github.com/lever/postings-api) and [Greenhouse](https://docs.greenhouse.io/job-board.html), plus [Jobicy](https://github.com/Jobicy/remote-jobs-api). It also reads a recent ASAI snapshot when one is available. Searches and resume text stay in the browser. The India, APAC or worldwide filter uses location labels. Check country restrictions and work authorization on the employer page.

The private Worker caches each feed for an hour and permits stale results for up to seven days. Jobicy has a separate hourly poll reservation even on failure. Keep its original URLs and attribution. Use only one importer per deployment. Feed status distinguishes unavailable sources from successful queries with zero matches. Results are capped at 48 per board.

For the local or Spring build, run the following from web with Node 24 before building. Repeat only when you need a fresh snapshot. Keep the SQLite cache between runs. The snapshot is a build input, so rebuild to update the site. A deployment may distribute these public job descriptions in its static files. Check source terms before redistribution.

    npm ci
    npm run feeds
    npm run local

For Chrome or Edge, open Discover, download the clipper and extract the ZIP. Open the browser's Extensions page, enable Developer mode and load the extracted folder. You can also load web/extension directly. Inspect every field before downloading the file. Reopen Discover, select Import job file, review the form and save. The clipper uses [activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab) only on request, reads public JobPosting metadata or selected text and drops most query parameters. Check the resulting link. It has no background service, host permissions or submission capability. Delete downloaded job files when finished.

## Review resumes and practice answers

Resumes, Compare and Discover accept local PDF, DOCX and TXT files up to 3 MiB. Only PDF files can be stored and sealed with a submission. DOCX reads body paragraphs. Check tables, columns and headers manually. Scanned PDFs need pasted text. The draft editor changes a working copy. Check numbers, dates and wording before downloading or using a draft. Evidence quotes and existing submissions stay intact.

Basic uses local rules and the optional [browser model](https://developer.chrome.com/docs/ai/prompt-api). A model download needs a compatible browser and user action. Resume editing and interview feedback can use an installed model or provide a prompt to copy. They never submit your draft to a provider. Offline mode disables discovery. For a disconnected comparison, use the standalone checker.

Personal mode on the private Worker defaults to OpenRouter free routing with a one-request key. The optional [OpenAI Responses API](https://developers.openai.com/api/docs/guides/text) uses two server-only settings, OPENAI_API_KEY and OPENAI_MODEL. Select a text model supporting the Responses API, instructions and max_output_tokens. Set a budget in the provider account first. Explicit confirmation applies to one edited summary. Each attempt counts toward five requests per UTC day, including failed calls. Requests use store=false and a 750 output token limit. Provider data handling terms still apply. There is no automatic paid fallback. Removing either setting disables OpenAI. Never use VITE_ variables for secrets.

## Email

Under Reminders select an upcoming task and open its Google Calendar event. Google receives a generic title and the time. Choose [Email](https://support.google.com/calendar/answer/37242) as a notification and save the event. Changes or deletion in CareerOS do not update a calendar copy.

For optional direct email on a private Worker, set RESEND_API_KEY and REMINDER_FROM in server settings with a sender authorized by [Resend](https://resend.com/docs/api-reference/emails/send-email). Enable email in Reminders. Only the signed-in owner can opt in. At the next successful mailbox update, one generic message groups up to 50 open reminders due after opt-in and within the last 24 hours. It goes only to TRACKER_OWNER. No title, employer or resume is sent. Delivery is best effort. A failed delivery can retry during the next update using the same [idempotency key](https://resend.com/docs/dashboard/emails/idempotency-keys). Paused or failed sync and long gaps can delay or skip reminders. Turn email off in Reminders. Erasing synchronized data removes the opt-in and receipts. Spring uses its separate SMTP scheduler and verified sign-in email. The local demo has no direct mail service.

## Read-only local MCP

Install Python 3.12 and run these from the repository root.

    python3 -m venv .venv
    .venv/bin/python -m pip install -r tools/requirements.txt
    .venv/bin/python tools/test_mcp.py

Export your own workspace, extract tracker.json to a private folder outside the repository and use absolute paths in a trusted MCP client's configuration.

```json
{
  "mcpServers": {
    "careeros": {
      "command": "/absolute/path/careeros/.venv/bin/python",
      "args": ["/absolute/path/careeros/tools/career_mcp.py"],
      "env": {"CAREEROS_EXPORT": "/private/export/tracker.json"}
    }
  }
}
```

The stdio server exposes stage_counts, find_roles and open_reminders. Search uses local TF-IDF weighting. Results contain role labels, counts and due times. A client can share those results with its model, so choose a trusted client. The server has no write tools, live mailbox integration or API key. Replace the exported file to refresh the snapshot. Stop the client and delete the file to withdraw access. Deleting a cloud workspace does not remove exports.

For an optional isolated container build, run `docker build -t careeros-tools tools`. Mount the single file read-only at /data/tracker.json, readable by UID 65532, and run with stdin and networking disabled using `docker run --rm -i --network none --read-only -v /absolute/path/tracker.json:/data/tracker.json:ro careeros-tools`.

## Evaluate the matching rules

After npm ci in web, run `python3 tools/evaluate.py` at the repository root. This uses the actual TypeScript classifier and a literal keyword baseline. The 12 synthetic cases are regression checks, not hiring accuracy or an LLM quality estimate. Compare additional classifiers by passing one or more JSON prediction files with one numeric value per case ID. Labels are 0 for missing, 0.4 for a mention and 1 for an example. The evaluator makes no network requests. The checks workflow uses disposable PostgreSQL, synthetic fixtures and mock providers.
