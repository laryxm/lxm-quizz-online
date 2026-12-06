CREATE TABLE rooms (
 id TEXT PRIMARY KEY,
 code TEXT NOT NULL UNIQUE,
 host_hash TEXT NOT NULL,
 bank TEXT NOT NULL,
 state TEXT NOT NULL,
 version INTEGER NOT NULL DEFAULT 0,
 created_at INTEGER NOT NULL,
 expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE players (
 id TEXT PRIMARY KEY,
 room_id TEXT NOT NULL REFERENCES rooms(id),
 name TEXT NOT NULL,
 name_key TEXT NOT NULL,
 token_hash TEXT NOT NULL,
 joined_at INTEGER NOT NULL,
 UNIQUE(room_id, name_key)
);
--> statement-breakpoint
CREATE TABLE answers (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 room_id TEXT NOT NULL REFERENCES rooms(id),
 player_id TEXT NOT NULL REFERENCES players(id),
 round INTEGER NOT NULL,
 question_id TEXT NOT NULL,
 text TEXT NOT NULL,
 created_at INTEGER NOT NULL,
 correct INTEGER NOT NULL DEFAULT 0,
 points INTEGER NOT NULL DEFAULT 0,
 UNIQUE(room_id, player_id, round)
);
--> statement-breakpoint
CREATE INDEX idx_players_room ON players(room_id);
--> statement-breakpoint
CREATE INDEX idx_answers_room_round ON answers(room_id, round);
