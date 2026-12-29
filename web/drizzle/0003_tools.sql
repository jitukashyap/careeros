CREATE TABLE feed_poll (source TEXT PRIMARY KEY, until_ms INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE reminder_preferences (member TEXT PRIMARY KEY, enabled_at INTEGER NOT NULL, address TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE reminder_receipts (member TEXT NOT NULL, task TEXT NOT NULL, due INTEGER NOT NULL, PRIMARY KEY(member,task,due));
