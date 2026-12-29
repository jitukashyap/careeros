# Verification record

- React demo and server-mode TypeScript builds succeeded. Fourteen frontend and Worker tests passed for state transitions, stale edits, submission snapshots, closure, link handling, importing, review matching, replay, filtering, EML extraction and mixed sample migration, private inbox authorization, pause and erasure, suggested stage changes and idempotent sync.
- In a browser, created a synthetic job, refreshed, opened its saved history, scheduled a follow-up and verified that the reminder appeared. Visual inspection was desktop only.
- Spring Boot archive built on Java 21. Nine backend tests passed with PostgreSQL 16.2, Flyway, a separate restricted runtime role and a one-connection application pool. Coverage includes retry receipts, stale writes, stage events, sealed attachments, account deletion, cross-owner visibility, CSRF, reminder closure and claiming, direct stage updates, permission boundaries for email references and parsing a synthetic Gmail payload.
- A fresh database was restored with pg_dump and pg_restore. Ordered row JSON matched for member, job, resume, submission, timeline, reminder and receipt. This only exercised synthetic data in an isolated local cluster.
- Docker Compose and real browser OIDC login were not exercised in the build environment. Neither SMTP delivery nor public production deployment, penetration testing, disaster recovery or user usability testing was performed. No external messages were sent.

The local import dialog was opened in the managed browser. File ingestion and duplicate handling were checked programmatically. The optional Google profile has not been exercised with live OAuth or real API calls. The mailbox review that produced the separate private tracker used the connected mailbox directly.


The Worker bundle was deployed privately. Its service updater wrote the initial mailbox-derived records and confirmed totals through a second request. A service-only call to the visitor mailbox was denied. The owner read and browser merge were exercised locally against the built Worker and SQLite. The local browser preview was used to open comparison, insights and practice, enter a synthetic answer, save and navigate questions. Hosted visitor login was not exercised. A linked background task was enabled but its first scheduled run had not occurred at verification time.

## Private workspace 0.4

The hosted release passed 17 frontend and Worker tests and a production TypeScript build. Tests use synthetic identities, in-memory SQLite and an object-storage test double. Coverage includes two clients sharing records, two simultaneous writers, denied cross-origin writes, separate member IDs, PDF access and cleanup, failed uploads, sealed submissions and migration replay. Testing these paths locally does not establish that a real two-device sign-in and file transfer has been completed.

## Reminders and connections 0.5

19 frontend and Worker tests passed. A browser download was observed using a synthetic follow-up. Eleven Spring tests passed with PostgreSQL, including consent identity and expiration checks, delivery preference checks and reminder claims. The database restore matched seven tables. No real Google authorization, mail delivery or calendar import was attempted.

## Version 0.6

21 frontend and Worker tests passed and the hosted build succeeded. Browser testing with synthetic pasted text matched three of four skills, recognized K8s and identified missing Kafka. PDF text extraction was checked separately against synthetic input. No private document was submitted to an external service.

## Version 0.7

23 frontend and Worker tests passed. Added tests for question-specific feedback, missing personal contribution, follow-up selection and duration hints.

## Version 0.8

25 frontend and Worker tests passed. Added tests for stage deduplication, missing dates, closed roles, skill counts and saved role filtering.

## Version 0.9

28 frontend and Worker tests and 11 Spring tests passed. Tested a fresh frontend install and a Java 21 production package with synthetic PostgreSQL data. Seven tables matched after local backup and restore. The npm audit reported no known findings in this lockfile. In three local runs on 500 synthetic applications the merge function took 293–344 ms before indexing and 16–37 ms after indexing. These are local timings, not production load tests. No real inbox data was used in the test suite.

## 0.10
All 34 web and Worker tests passed, along with the hosted artifact and server UI builds. Browser checks at 320 and 390 CSS pixels used synthetic data. Checked the tracker, navigation, Discover filters, profile modal and a comparison with a missing skill, one mention and one project example. Authenticated profile responses, private access and free routing were tested with fixtures. The production service returned employer feed counts. No external model request with a real key was made. No physical handset test or authenticated hosted browser session.

## 0.11
All 36 tests passed. The new tests distinguish machine learning experience from a learning goal and verify that a project example improves discovery rank. Exercised the generated offline checker in an isolated script environment with no network APIs, including extraction, a missing skill, scoring and clearing. Hosted artifact and server UI checks cover the same web source. This release did not change Java business logic or repeat the PostgreSQL suite.

## Release 0.14

- All 55 web and Worker tests passed. Local, server UI and hosted production builds passed. Inspected a fictional Java resume in Chrome and verified that the editable draft preserved the figure and replaced the long dash. Checked Discover and Reminders in the demo.
- Java 21 and disposable PostgreSQL 17 passed all 12 backend tests, including the new contact and offer fields and date validation. The test database used synthetic records.
- A local live feed pass returned 202 filtered listings across 15 responding sources. All eight new employers and Jobicy contributed. Feed availability, eligibility and job status change over time.
- Ran an MCP client against the Python stdio server with a synthetic export. All three tools returned the expected scope. The 12-case evidence benchmark passed. This measures the local matching rules only.
- Tested paid API consent, quotas, email opt-in, retry and deduplication with simulated providers. No paid requests or real mail were sent. Validated the clipper ZIP, JavaScript syntax and import checks. Browser extension installation, a real calendar import, live provider delivery, Docker execution and cross-browser checks remain unverified.
