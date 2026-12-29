# CareerOS · private tracker 0.14.0

## Release 0.14

[Integration guide](INTEGRATIONS.md) covers the Chrome and Edge job clipper, 16 employer boards, Jobicy, local job snapshots, Google Calendar email alerts, optional direct mail, OpenAI setup, read-only MCP tools and the evidence benchmark.

Discover lets you import a reviewed posting as a draft. Track contacts, referrals, offer terms and decision deadlines on each application. Compare offers alongside job requirements. Resumes, Discover and Compare read local PDF, DOCX and TXT files. The writing editor works on a copy. Interview feedback and resume suggestions can run on device. OpenAI and direct mail are disabled until configured. The public source contains no personal workspace.

## Releases 0.12 and 0.13

Compare two to five jobs or multiple resume versions. Use local evidence checks and optional browser AI. The responsive tracker has guided screens, keyboard navigation and lazy-loaded views.

## Release 0.11

Discover can use a selected PDF to prioritize roles that match actual work examples, show a coverage report on each visible role and carry the selected text into a deeper comparison. The PDF is parsed in memory. Only recognized target skill names remain in the filters after leaving Discover. Reset clears the active search. Use the experience selector to adjust the initial three-year search preference. Tracked jobs are hidden by default and can be included again. Existing tracker entries also have a direct comparison action.

## Release 0.10

Open Resumes to rank up to five text PDFs plus a pasted resume against a JD. Check the extracted requirements and edit them before comparing. The score weights required, core and preferred skills at 3, 2 and 1. A mention receives 40% credit. Action verbs are a heuristic. Verify the original lines, dates, experience and eligibility manually. The report can miss synonyms and misread headings or negation.

Basic runs in the browser. Community can check common skills in comparable public postings. Personal sends only an approved summary and a one-request key through the owner-only Worker to OpenRouter. It requests the free router with provider data collection denied and has no paid fallback. Shared reviews need an optional COMMUNITY_FREE_KEY with a 20-request UTC daily cap. Leave it unset by default. Offline skips discovery and provides a standalone, network-disabled HTML text checker. The dashboard, saved file library and mailbox still use the network.

The private Worker provides profile and employer feeds. PROFILE_NAME is an optional private account label. TRACKER_OWNER must match the authenticated email. Feed searches use fixed employer identifiers with an hour cache, and no resume text, user preferences or account details. A manually refreshed ASAI snapshot expires after 30 days. Verify all listings on the original site. The standalone Spring UI supports the local comparison and search links. The Worker endpoints require a separate private deployment.

## Release 0.9

Stale mailbox merges are rejected after erasure. Erasing synchronized data now clears the mailbox and workspace together and queues PDF removal in the same database transaction. Refreshing a workspace retries pending object cleanup. Screen-reader focus, small-screen controls and reduced motion styles were updated. Keep the personal Worker private. Public registration still requires a separate deployment, connected provider verification, isolation tests with real sign-in and operational readiness checks.

## Release 0.8

Insights distinguishes stages reached from current stages, highlights confirmed rejection emails on closed roles, shows date coverage, and counts common requirements across descriptions. Find similar roles ranks saved jobs locally. External job search starts only when you follow the LinkedIn link.

## Release 0.7

Practice now provides rule-based feedback on answer structure, a follow-up prompt and a separate response field. Each role supports eight rounds of notes within a shared 24,000-character limit. Saved answers and notes sync in the private workspace. Review runs locally and does not verify technical correctness.

## Release 0.6

On Resumes, paste a job description or select a saved role. Choose a stored document, read a local PDF, or paste text. Review the extracted text and edit the suggested terms before checking coverage. Matches use a local vocabulary and exact boundaries. Highlights cite original lines and can be edited and downloaded. The checker never saves its text or calls an external model. Image-only PDFs need text pasted separately.

One Spring Boot 3.5 application serves a React 19 / TypeScript tracker. Each authenticated user gets their own workspace at the same origin. This is pilot code, with a second local-only demo build for design review. Use fictional data during evaluation.

## Reminders and connections 0.5

Reminders can be downloaded individually or in a single iCalendar file for open tasks. Each entry lasts 15 minutes and requests a 10-minute warning. These are snapshots. Changes to CareerOS do not update a calendar copy. Only titles and timing are exported with event identifiers. Browser alerts are opt-in on this device and require an open tab and browser support.

The Spring deployment separates Gmail consent from sign-in and supports email preferences. The hosted personal Worker continues to use its own mailbox schedule. Keep these deployments separate.

## Private tracker 0.4

The hosted tracker uses ChatGPT sign-in and a second, server-side owner check. D1 stores a workspace revision for each authenticated member. R2 keeps PDF objects private. The hosted release needs the DB and BUCKET bindings. Keep the mailbox service on an owner-only origin. The Spring and local builds remain available for separate testing.

On every browser used with 0.3, open Settings, download the earlier browser backup, then choose **Import into my account**. The tracker matches Gmail message IDs, remaps reminders, keeps cloud edits on conflict, and leaves original browser data untouched. Import from the most up-to-date device first. Refresh the other device to see changes. For overlapping edits, compare with the backup before clearing old browser storage.

A change uses a conditional write against the last read revision. Concurrent saves can require a refresh and retry. Each workspace supports 1.65 MB of serialized records and 20 separate PDFs of up to 3 MiB each. Removed PDFs lose access immediately. Object deletion retries on workspace reads. An interrupted upload can leave an inaccessible object queued for cleanup after 24 hours.

## What changed in 0.3

Open Compare to see requirements, location, salary and progress for two roles. Edit the description to fill in requirements a receipt omitted. Practice offers five prompts per role, using the role title, employer and an extract from the description. Save drafts before switching jobs. Insights counts current stages and highlights up to seven follow-ups for roles waiting at least a week. The speaking-time estimate assumes 130 words per minute. No model receives application data.

The repository has three execution modes. The Spring service is for testing individual OIDC accounts. The local browser build uses IndexedDB and no network sync. The separate private hosted pilot uses an owner-only Worker and a scheduled mailbox reader. Mailbox records, saved job edits, tasks, practice answers and files travel between devices on the same account. Do not use shared browser profiles. A manual refresh reads the latest stored mailbox results. The scheduled job checks for new messages while the site is closed.

New records are added automatically. A subsequent employer decision appears for review without closing an existing job or changing reminders. Different role names, aliases, absent titles, repeated attempts and digest emails may need correction. Review flags are prompts for the user, not a guarantee of correct classification.

## Quick start

### Local browser demo

With Node 24, run the following from this folder.

    cd web
    npm ci
    npm test
    npm run local
    npm exec -- vite preview --host 127.0.0.1

Visit the local URL printed by Vite. This build starts empty. Import a CareerOS inbox HTML or JSON file or one or more downloaded .eml messages. Select the rows to save. The browser reads files locally, without executing imported HTML. Anyone using the same browser profile and origin can see this local workspace. Do not use a shared browser. Clearing local data will not remove downloaded files. The local version has no live connection to a mailbox.

### Full app on a development machine

Requires Bash, curl, Docker Compose v2, JDK 21, Maven 3.9 and Node 22.12+ or 24. Run from the extracted root folder.

    bash local.sh

The script starts a local PostgreSQL instance and Keycloak realm, waits for discovery, builds the server UI and Java archive, and runs it on the host. Visit http://localhost:8080, choose sign in, then register a local test account. A new workspace is empty. The identity provider uses http://localhost:8180. Use localhost consistently for the redirect. After stopping Java, use docker compose stop to preserve the volumes. Local credentials and HTTP cookies are strictly for development. The local launch script skips the database tests to avoid adding fixtures to your workspace.

### Other environments

Configure DB_URL (PostgreSQL JDBC URL), DB_PASSWORD (career_app), DB_MIGRATOR and DB_MIGRATOR_PASSWORD. The runtime must be a non-owner role named career_app with no elevated privileges or schema creation rights. Create it before migration. Use a dedicated database and schema owner for migrations. Keep the public schema closed to untrusted writers. Use separate migration jobs and disable runtime Flyway for production so the app does not hold elevated credentials.

Set OIDC_ISSUER, OIDC_ID and OIDC_SECRET for an OIDC client with identity, profile and email scopes. Register the HTTPS callback at /login/oauth2/code/career on your domain. Use TLS and secure cookies. Only trust forwarded headers from an authenticated proxy that overwrites incoming forwarding headers. For server builds use bash build.sh -DskipTests, then java -jar target/careeros-0.14.0.jar. Run tests separately against an isolated database.

Optional SMTP is disabled by default. With approved delivery settings, configure CAREER_EMAIL=true, CAREER_FROM, SPRING_MAIL_HOST, SPRING_MAIL_PORT, SPRING_MAIL_USERNAME and SPRING_MAIL_PASSWORD. Use a verified sign-in email and a STARTTLS relay. The scheduler polls every 30 seconds. Mail is generic and only sent to the verified account address. Verified users can opt into email under Settings. Only reminders due after the start of the current opt-in period qualify. In-app due items remain visible without SMTP.

## Release-one model

- Save a job with title and company. A link needs no description. Salary is free text so people can include a currency, pay period and range. The application date is optional. Each card represents one opportunity or attempt. Create a separate card for reapplication.
- Use board, list, search, filters, sort, menu actions or drag-and-drop. Closed and archived records are available from the status selector. Closing or archiving marks open reminders complete. Reopening does not reactivate them.
- Add PDFs under Resumes. Every upload is a new immutable version. To record what went out, open the job, attach the exact resume and confirm. No application is sent. One file is sealed per submission. Job edits cannot replace the file or rewrite the original snapshot. Explicit job deletion removes that history and unlocks any otherwise unused PDF.
- Reminders support scheduling, completing, reopening, editing the time and deleting. Dates render in the viewer's local zone. The due indicator refreshes every 30 seconds. Settings provides a ZIP export with JSON and PDFs. Account deletion removes this application's live data and invalidates access to that workspace. It does not delete the identity provider's account or historical backups.
- The tracker does not submit job applications or contact recruiters.

## Data and security

The authenticated server session pins the workspace UUID returned at OIDC login. A deleted workspace cannot be reused through a stale session. Transactions bind tenant context locally. PostgreSQL row-level policies and composite foreign keys constrain the runtime role. An advisory lock serializes writes in a small personal workspace. A trigger increments job versions and records every initial or changed stage, including SQL updates. A separate sealed row captures the submitted record and links the immutable PDF. The application has no direct write grants on submissions or history. Table-owner privileges are limited to trusted schema code. Runtime isolation depends on trusted application SQL and validated OIDC identity.

Small PDFs live inside PostgreSQL in this pilot to permit a single transactional backup and erasure path. The current limits are 3 MiB per PDF, 20 PDFs, 500 roles and 2,000 reminders per account. Use separate private object storage with exact version references, content scanning and retention controls before scaling. The current signature check and attachment-only download are not malware scanning.

## Checks

The backend test suite inserts synthetic data. Use an empty disposable database owned by the configured test migrator with career_app already present. Do not point tests at shared accounts. Run mvn test after supplying DB_URL, DB_PASSWORD, DB_MIGRATOR, DB_MIGRATOR_PASSWORD. Tests use a mock OIDC principal and real PostgreSQL. The optional check-restore.sh expects a local disposable database named tracker, PostgreSQL CLI tools and a local bootstrap administrator with PGHOST=127.0.0.1, PGPORT and PGUSER set. It restores into a new temporary database, compares seven tables, then removes the temporary copy. See VERIFICATION.md.

## Before public registration

Run the full managed-login flow, authenticated browser tests, accessibility and phone testing, supported-country privacy review and retention enforcement. Add account-deletion reauthentication, abuse protection, upload scanning, per-user mail controls, retry reconciliation, session and security monitoring, private export-at-scale and deletion replay after restores. Limit or prune receipts and page larger workspaces. Audit dependencies and deployment secrets. Do not expose the sample Docker setup to the internet.


## Scan Gmail in the server build

Enable the Gmail API in a Google Cloud project, configure an OAuth web client and register both /login/oauth2/code/career and /login/oauth2/code/gmail on the same HTTPS origin. For a private pilot, set test users and request the read-only Gmail scope. Use SPRING_PROFILES_ACTIVE=gmail, OIDC_ISSUER=https://accounts.google.com, OIDC_ID and OIDC_SECRET, plus the normal database settings. Never put client secrets in the React project. See the [Gmail API scope list](https://developers.google.com/workspace/gmail/api/auth/scopes) and [message search](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/list).

Use ordinary login first. In Settings, choose Connect Gmail and authorize the same account within five minutes. A different subject or expired link attempt ends the session. Disconnect removes the session grant and leaves imported records intact. To revoke provider consent, remove the app in your Google account. The read-only scope covers more than job mail. Reconnect when the token expires. Test with an approved Google project before wider use.

Choose Import from email, then Scan Gmail. The server searches the last 90 days on demand and returns up to 25 messages per page. Load older pages before editing the review list. No scheduled sync runs. No emails are sent, labeled or marked read by the scanner. The scan accesses message headers and MIME body fields. It does not fetch attachment IDs. The browser receives transient message text for classification. The save path stores approved fields, message IDs, dates, event labels and review marks. Never log HTTP bodies, tokens or uploaded messages. No raw mail is required to deploy this project.

The parser uses English language patterns. A viewed notice is not an interview. Invitations may be old, automated or already completed. Notifications without an explicit applied date keep that date empty. Click the date or an email link to review a Gmail message in the first signed-in account. EML files use a local fingerprint and cannot deep link. Do not mix imports from different sources without reviewing matches. A separate posting, repeated submission or application digest may require a manual correction. A rejection can be matched to an existing employer and title only after review. Verify the proposed stage before importing. Manual changes can be made in job details.

Browser batches use a single IndexedDB transaction. Server imports issue one version-checked write per selected job. If a write fails midway, reload and scan again to skip the saved rows. Duplicate detection is client-side and does not guarantee uniqueness across simultaneous imports from two tabs. A new scan can still surface a deleted application while its confirmation remains in Gmail.


## Private deployment adapter

The hosted adapter is separate from the Spring API. Its service endpoint relies on a private authenticated gateway, an owner-only audience, stripped service credentials and trusted visitor headers. Do not expose it on a public origin. Hosting identifiers, real data and credentials are excluded from this portable archive. The hosted build command needs a site-specific .openai/hosting.json with DB and BUCKET bindings and a TRACKER_OWNER runtime secret. Use the local build or the Spring deployment instructions above elsewhere.

The scheduled mailbox reader checks for paused status, searches Gmail with overlap, writes only structured records, and verifies the resulting count through a second request. Message IDs are unique. It never sends, labels or deletes Gmail messages. Erasing synced records pauses intake and clears the cloud workspace. Resuming can reimport recent receipts. Existing downloads, exports and other browsers can retain copies. The hosted service does not supply per-visitor Gmail account authorization. Keep it private.
