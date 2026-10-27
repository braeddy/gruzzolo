-- gruppi di spese condivise: ogni record (spesa, pagamento, persona) è cifrato con il codice del gruppo
CREATE TABLE IF NOT EXISTS group_vaults (
  id TEXT PRIMARY KEY,
  auth TEXT NOT NULL,
  created_at TEXT NOT NULL
);
-- seq cresce a ogni scrittura: i dispositivi chiedono "dammi tutto quello dopo il numero X"
CREATE TABLE IF NOT EXISTS group_records (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id TEXT NOT NULL,
  rec_id TEXT NOT NULL,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS group_records_rec ON group_records (group_id, rec_id);
CREATE INDEX IF NOT EXISTS group_records_seq ON group_records (group_id, seq);
