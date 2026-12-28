CREATE TABLE workspace (
 member TEXT PRIMARY KEY,
 revision TEXT NOT NULL,
 body TEXT NOT NULL,
 objects TEXT NOT NULL,
 modified TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE object_cleanup (
 member TEXT NOT NULL,
 object_key TEXT NOT NULL,
 due INTEGER NOT NULL,
 PRIMARY KEY(member,object_key)
);
