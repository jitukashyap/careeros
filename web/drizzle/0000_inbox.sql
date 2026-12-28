CREATE TABLE mailbox (
 message_id TEXT PRIMARY KEY,
 batch_key TEXT NOT NULL,
 event_time TEXT NOT NULL,
 record TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE sync_state (
 id INTEGER PRIMARY KEY CHECK(id=1),
 last_check TEXT NOT NULL,
 paused INTEGER NOT NULL DEFAULT 0
);
