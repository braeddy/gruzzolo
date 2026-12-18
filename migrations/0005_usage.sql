-- quanti usano l'app: solo totali per giorno (dispositivi attivi, nuovi, da cosa), nessun dato di chi la usa
CREATE TABLE IF NOT EXISTS usage (
  day TEXT NOT NULL,
  key TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, key)
);
