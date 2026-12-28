CREATE TABLE career_feed (
 source TEXT PRIMARY KEY,
 checked TEXT NOT NULL,
 listings TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE community_limits (
 period TEXT PRIMARY KEY,
 used INTEGER NOT NULL DEFAULT 0
);
