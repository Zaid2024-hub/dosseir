CREATE TABLE IF NOT EXISTS cases (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  code             TEXT    UNIQUE NOT NULL,
  mode             TEXT    NOT NULL CHECK(mode IN ('solo', 'duo')),
  creator_description TEXT NOT NULL,
  relationship_type   TEXT,
  non_negotiables     TEXT,
  dealbreakers        TEXT,
  status           TEXT    NOT NULL DEFAULT 'open'
                          CHECK(status IN ('open', 'awaiting_b', 'complete')),
  report_content   TEXT,
  created_at       DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS questions (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  case_id   INTEGER NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  number    INTEGER NOT NULL,
  scenario  TEXT    NOT NULL,
  options   TEXT    NOT NULL,
  UNIQUE(case_id, number)
);

CREATE TABLE IF NOT EXISTS answers (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  case_id         INTEGER NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  role            TEXT    NOT NULL CHECK(role IN ('A', 'B')),
  question_id     INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  selected_option TEXT    NOT NULL,
  submitted_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(case_id, role, question_id)
);
