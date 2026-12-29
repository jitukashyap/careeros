# Pilot HTTP contract

The current API is smaller than the roadmap. It uses same-origin cookies. Fetch GET /api/session first for signedIn and token. All unsafe requests require the returned X-CSRF-TOKEN value. Refresh it after sign-in. Redirect the browser to /oauth2/authorization/career for OIDC login. POST /api/logout signs out of this application.

| Method | Path | Effect |
|---|---|---|
| GET | /api/workspace | Lists personal jobs, tasks, document metadata, sealed snapshots and history for the bounded workspace. Binary files load separately. |
| PUT | /api/jobs/{uuid} | Full job write. Version 0 creates. Later writes move stages, edit, archive, restore or attach the submission. |
| DELETE | /api/jobs/{uuid} | Removes the job and associated tasks, stage history and submission. |
| PUT | /api/reminders/{uuid} | Schedule, revise, reschedule or complete via done. |
| DELETE | /api/reminders/{uuid} | Delete a reminder. |
| POST | /api/files/{uuid} | Multipart field file, PDF up to 3 MiB. UUID is the immutable version identifier. |
| GET | /api/files/{uuid} | Authenticated binary attachment. |
| DELETE | /api/files/{uuid} | Delete an unused file version. |
| DELETE | /api/account | Remove the live workspace and invalidate session. |

Job and reminder PUT and DELETE requests require an integer If-Match containing the known version. This pilot uses a bare integer rather than standard quoted ETag syntax. Generate a UUID Idempotency-Key per logical mutation to jobs, files and reminders. Retry identical requests with the same key. Changed requests using the same key conflict. Success returns 200 with an empty body. Refetch the workspace to update versions. Current UI does not auto-retry ambiguous network failures. Reload before trying again.

Payload fields follow web/src/model.ts. Server-generated created and updated timestamps are ignored on input. An empty string or null for resume means no submission, and an existing association cannot be cleared. Applied date is YYYY-MM-DD or empty. Reminder due is an ISO instant. The stage vocabulary is Saved, Applied, Interview, Offer, Closed. Archived is independent of stage. Invalid requests return 400, unauthenticated access 401, invalid CSRF 403, missing scoped references 404, conflicts 409, stale writes 412 and collection limits 429.

## Email import

The workspace response includes gmailEnabled. The gmail profile adds authenticated, CSRF-protected POST /api/inbox/scan. Send {"page":""} to begin and then pass the opaque next token as page until next is empty. The no-store response contains messages with id, at, from, subject and text, plus next. The query, user and time window are server-controlled. This read does not add jobs. Results are transient and may contain personal data.

The job PUT accepts an optional mail string containing a JSON array with up to 60 references and a total of 16,000 characters. Each has id, at, kind, source and optional handled. Gmail IDs are hexadecimal. EML fingerprints use the local- prefix. Preserve the mail value when editing a job. The client creates Gmail links from validated IDs. Subject, sender, raw body, tokens and attachments are not reference fields. Server snapshots and exports include the references.

## Preferences and connections in 0.5

On the Spring server, the workspace exposes gmailConnected and emailAvailable in addition to gmailEnabled and emailEnabled. All changes require a signed-in session and CSRF token. POST /api/inbox/connect starts a five-minute consent window. Follow with top-level navigation to /oauth2/authorization/gmail. DELETE /api/inbox/connect removes the session grant. PUT /api/reminder-email accepts a JSON boolean. Enabling delivery requires a verified address and configured SMTP. These endpoints are separate from the private hosted mailbox updater.

## Contacts and offers in 0.14

Job records now support optional strings contact (240 characters), referral (240), offer (1,200) and deadline (empty or a valid YYYY-MM-DD). Include these fields on subsequent full writes to preserve them. Existing jobs default to empty values. The deadline is a date only. Use Reminders for a timed alert. These fields are included in workspace exports.

## Private Worker in 0.14

These routes require the private gateway, verified owner identity and a configured TRACKER_OWNER. They are separate from the Spring session API. Mutations require the same origin and JSON content.

| Method | Path | Contract |
|---|---|---|
| GET | /sync/discover | Returns feeds with freshness and counts, plus normalized public job postings. No user query is forwarded. |
| GET | /sync/reminder-email | Returns available and enabled flags. |
| POST | /sync/reminder-email | Send X-CareerOS-Settings set to 1 and a boolean enabled field. Recipient is fixed by the owner configuration. |
| POST | /sync/review | Send X-CareerOS-Review set to 1. Personal mode can request provider openai only with confirmed set to true. Review text is limited to 9,000 characters. The server never returns provider credentials. |

The private mail adapter checks opted-in reminders after a successful mailbox update. It does not change the Gmail reader's permissions. The local MCP process has no network routes. See [integration setup](INTEGRATIONS.md).
