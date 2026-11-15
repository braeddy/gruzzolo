-- allegati delle spese dei gruppi (foto di scontrini, bollette in PDF): il file cifrato sta in Workers KV (FILES),
-- qui solo quanto pesa, per tenere ogni gruppo dentro il suo spazio e cancellarli tutti quando si elimina il gruppo
CREATE TABLE IF NOT EXISTS group_files (
  group_id TEXT NOT NULL,
  id TEXT NOT NULL,
  size INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (group_id, id)
);
