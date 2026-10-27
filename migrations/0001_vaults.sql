-- copie cifrate dei dati per la sincronizzazione tra dispositivi (il server non può leggerle)
CREATE TABLE IF NOT EXISTS vaults (
  id TEXT PRIMARY KEY,
  auth TEXT NOT NULL,
  version INTEGER NOT NULL,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
